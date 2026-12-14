use std::fs;

pub const UID: u32 = 10001;

fn admitted_status(status: &str) -> bool {
    let uid = UID.to_string();
    let value = |key| status.lines().find_map(|line| line.strip_prefix(key));
    let ids_ok = |key| value(key).is_some_and(|s| {
        let ids: Vec<_> = s.split_whitespace().collect();
        ids.len() == 4 && ids.iter().all(|id| *id == uid)
    });
    ids_ok("Uid:") && ids_ok("Gid:")
        && value("Groups:").is_some_and(|s| s.split_whitespace().all(|group| group == uid))
        && value("NoNewPrivs:").is_some_and(|s| s.trim() == "1")
        && ["CapInh:", "CapPrm:", "CapEff:", "CapBnd:", "CapAmb:"].iter().all(|key|
            value(key).and_then(|s| u64::from_str_radix(s.trim(), 16).ok()) == Some(0))
}

pub fn check_current() -> bool {
    fs::read_to_string("/proc/self/status").is_ok_and(|s| admitted_status(&s))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn identity_requires_all_ids_zero_caps_and_no_new_privileges() {
        let good = "Uid:\t10001 10001 10001 10001\nGid:\t10001 10001 10001 10001\nGroups:\t\nNoNewPrivs:\t1\nCapInh:\t0\nCapPrm:\t0\nCapEff:\t0\nCapBnd:\t0\nCapAmb:\t0\n";
        assert!(admitted_status(good));
        for bad in [good.replace("Uid:\t10001", "Uid:\t0"),
            good.replace("Gid:\t10001", "Gid:\t0"), good.replace("Groups:\t", "Groups:\t0"),
            good.replace("NoNewPrivs:\t1", "NoNewPrivs:\t0"),
            good.replace("CapEff:\t0", "CapEff:\t1"), good.replace("CapBnd:\t0", "CapBnd:\t1"),
            good.replace("CapAmb:\t0", "CapAmb:\t1")] {
            assert!(!admitted_status(&bad));
        }
        assert!(!admitted_status(""));
    }
}
