//! Fixed-path, offline disk initialization. No shell, network or recursive chown.
#[path = "../identity.rs"]
mod identity;

use std::{env, fs::{self, File, OpenOptions}, io, os::{fd::AsRawFd,
    unix::{fs::{MetadataExt, OpenOptionsExt, PermissionsExt}, process::CommandExt}},
    path::Path, process::{Command, ExitCode}};

const MOUNT: &str = "/var/lib/capital-ai-agent";
const APP: &str = "/usr/local/bin/capital-ai-rusti-http";
type Result<T> = std::result::Result<T, &'static str>;

#[derive(Clone, Copy)]
struct Metadata { uid: u32, gid: u32, mode: u32 }
fn metadata(file: &File) -> Result<Metadata> {
    let m = file.metadata().map_err(|_| "MOUNT_STAT_FAILED")?;
    if !m.is_dir() { return Err("MOUNT_NOT_DIRECTORY"); }
    Ok(Metadata { uid: m.uid(), gid: m.gid(), mode: m.mode() & 0o7777 })
}
fn open_mount(path: &Path) -> Result<File> {
    let mounts = fs::read_to_string("/proc/self/mountinfo").map_err(|_| "MOUNTINFO_UNAVAILABLE")?;
    if !mounts.lines().any(|line| line.split_whitespace().nth(4) == path.to_str()) {
        return Err("PERSISTENT_MOUNT_NOT_PROVEN");
    }
    for ancestor in path.ancestors() {
        let m = fs::symlink_metadata(ancestor).map_err(|_| "MOUNT_ANCESTRY_UNAVAILABLE")?;
        if !m.is_dir() || m.file_type().is_symlink() { return Err("MOUNT_ANCESTRY_DENIED"); }
        if ancestor != path && (m.uid() != 0 || m.mode() & 0o022 != 0) {
            return Err("MOUNT_ANCESTRY_DENIED");
        }
    }
    OpenOptions::new().read(true).custom_flags(libc::O_DIRECTORY | libc::O_NOFOLLOW | libc::O_CLOEXEC)
        .open(path).map_err(|_| "MOUNT_OPEN_FAILED")
}
fn empty_for_initialization(path: &Path) -> Result<()> {
    for entry in fs::read_dir(path).map_err(|_| "MOUNT_LIST_FAILED")? {
        let entry = entry.map_err(|_| "MOUNT_LIST_FAILED")?;
        // A fresh ext4 disk can contain this system directory. Never mutate it.
        if entry.file_name() != "lost+found" { return Err("NONEMPTY_UNADMITTED_MOUNT_DENIED"); }
        let m = fs::symlink_metadata(entry.path()).map_err(|_| "SYSTEM_DIRECTORY_DENIED")?;
        if !m.is_dir() || m.file_type().is_symlink() || m.uid() != 0
            || m.gid() != 0 || m.mode() & 0o7777 != 0o700
            || fs::read_dir(entry.path()).map_err(|_| "SYSTEM_DIRECTORY_DENIED")?.next().is_some() {
            return Err("SYSTEM_DIRECTORY_DENIED");
        }
    }
    Ok(())
}
fn initialize(path: &Path, file: &File) -> Result<(Metadata, Metadata)> {
    let before = metadata(file)?;
    if before.mode & 0o7000 != 0 { return Err("SPECIAL_MOUNT_MODE_DENIED"); }
    // Platform-created fresh disks can have different numeric owners. Never
    // assume a UID: any unadmitted ownership requires an actually empty disk.
    if before.uid != identity::UID || ![0, identity::UID].contains(&before.gid) {
        empty_for_initialization(path)?;
    }
    // Descriptor-based mutation only, after validating the exact named inode.
    // Render gives a disk to just this instance; no concurrent disk writer.
    let named = fs::symlink_metadata(path).map_err(|_| "MOUNT_CHANGED")?;
    let opened = file.metadata().map_err(|_| "MOUNT_CHANGED")?;
    if named.ino() != opened.ino() || named.dev() != opened.dev() || !named.is_dir() {
        return Err("MOUNT_CHANGED");
    }
    if before.uid != identity::UID || before.gid != identity::UID {
        // SAFETY: fd is an open, verified directory; numeric IDs are fixed.
        if unsafe { libc::fchown(file.as_raw_fd(), identity::UID, identity::UID) } != 0 {
            return Err("MOUNT_CHOWN_FAILED");
        }
    }
    if before.mode != 0o700 {
        file.set_permissions(fs::Permissions::from_mode(0o700)).map_err(|_| "MOUNT_CHMOD_FAILED")?;
    }
    file.sync_all().map_err(|_| "MOUNT_SYNC_FAILED")?;
    let after = metadata(file)?;
    if after.uid != identity::UID || after.gid != identity::UID || after.mode != 0o700 {
        return Err("MOUNT_FINAL_STATE_DENIED");
    }
    Ok((before, after))
}
fn drop_privileges() -> Result<()> {
    // Single-threaded launcher. No user-controlled executable, shell or args.
    // SAFETY: documented Linux calls, fixed IDs and null pointer for zero groups.
    unsafe {
        if libc::geteuid() == 0 {
            if libc::setgroups(0, std::ptr::null()) != 0
                || libc::prctl(libc::PR_SET_KEEPCAPS, 0, 0, 0, 0) != 0
                || libc::prctl(libc::PR_CAP_AMBIENT, libc::PR_CAP_AMBIENT_CLEAR_ALL, 0, 0, 0) != 0 {
                return Err("PRIVILEGE_DROP_FAILED");
            }
            for capability in 0..64 {
                if libc::prctl(libc::PR_CAPBSET_DROP, capability, 0, 0, 0) != 0
                    && io::Error::last_os_error().raw_os_error() != Some(libc::EINVAL) {
                    return Err("CAPABILITY_DROP_FAILED");
                }
            }
            if libc::setresgid(identity::UID, identity::UID, identity::UID) != 0
                || libc::setresuid(identity::UID, identity::UID, identity::UID) != 0 {
                return Err("PRIVILEGE_DROP_FAILED");
            }
        }
        if libc::prctl(libc::PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) != 0 {
            return Err("NO_NEW_PRIVILEGES_FAILED");
        }
    }
    if !identity::check_current() { return Err("RUNTIME_IDENTITY_DENIED"); }
    Ok(())
}
fn run() -> Result<()> {
    let args: Vec<_> = env::args().skip(1).collect();
    let action = match args.as_slice() {
        [] => "run",
        [arg] if arg == "--inspect" => "inspect",
        [arg] if arg == "--initialize" => "initialize",
        _ => return Err("MAINTENANCE_ACTION_DENIED"),
    };
    let path = Path::new(MOUNT);
    let file = open_mount(path)?;
    if action == "inspect" {
        let m = metadata(&file)?;
        println!("{}", serde_json::json!({"schema":"CAPITAL_AI_RUSTI_DISK@1",
            "event":"disk_inspected","uid":m.uid,"gid":m.gid,"mode":format!("{:o}",m.mode)}));
        return Ok(());
    }
    let (before, after) = initialize(path, &file)?;
    drop(file);
    drop_privileges()?;
    eprintln!("{}", serde_json::json!({"schema":"CAPITAL_AI_RUSTI_DISK@1",
        "event":"disk_admitted","previousUid":before.uid,"previousGid":before.gid,
        "previousMode":format!("{:o}",before.mode),"uid":after.uid,"gid":after.gid,
        "mode":"700","rootlessRuntime":true,"capabilities":"0","noNewPrivs":true}));
    if action == "initialize" { return Ok(()); }
    let _error = Command::new(APP).exec();
    Err("APP_EXEC_FAILED")
}
fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(code) => {
            eprintln!("{}", serde_json::json!({"schema":"CAPITAL_AI_RUSTI_EVENT@1",
                "event":"startup_blocked","stage":"disk_bootstrap","code":code,"providerReady":false}));
            ExitCode::FAILURE
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::symlink;
    #[test]
    fn nonempty_or_symlinked_system_directory_is_not_initializable() {
        let dir = env::temp_dir().join(format!("rusti-bootstrap-{}",std::process::id()));
        fs::create_dir(&dir).unwrap();
        assert!(empty_for_initialization(&dir).is_ok());
        fs::write(dir.join("data"), b"preserve").unwrap();
        assert_eq!(empty_for_initialization(&dir), Err("NONEMPTY_UNADMITTED_MOUNT_DENIED"));
        fs::remove_file(dir.join("data")).unwrap();
        symlink("/tmp", dir.join("lost+found")).unwrap();
        assert_eq!(empty_for_initialization(&dir), Err("SYSTEM_DIRECTORY_DENIED"));
        fs::remove_file(dir.join("lost+found")).unwrap();
        fs::remove_dir(dir).unwrap();
    }
    #[test]
    fn ordinary_directory_is_not_a_persistent_mount() {
        let dir = env::temp_dir().join(format!("rusti-nonmount-{}",std::process::id()));
        fs::create_dir(&dir).unwrap();
        assert_eq!(open_mount(&dir).err(), Some("PERSISTENT_MOUNT_NOT_PROVEN"));
        fs::remove_dir(dir).unwrap();
    }
}
