import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRecipe, reconcileRecipeLock } from './verify-os-source-mirror.mjs';

async function checksum(path) {
  const hash = createHash('sha512');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
function regular(path) {
  let stat;
  try { stat = lstatSync(path); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  if (!stat.isFile() || stat.isSymbolicLink()) throw Error('Unsafe source file');
  return true;
}
function urls(file) {
  const result = ['v3.24', 'v3.18'].map(release => `https://distfiles.alpinelinux.org/distfiles/${release}/${file}`);
  if (/^readline83-00[1-3]\.patch$/.test(file)) {
    result.push('https://ftp.gnu.org/gnu/readline/readline-8.3-patches/' + file.replace(/\.patch$/, ''));
  }
  if (/^(protocols|services)-6\.4$/.test(file)) {
    result.push('https://salsa.debian.org/md/netbase/-/raw/v6.4/etc/' + file.replace(/-6\.4$/, ''));
  }
  return result;
}
function download(url, output) {
  execFileSync('curl', ['--fail', '--silent', '--show-error', '--proto', '=https',
    '--proto-redir', '=https', '--tlsv1.2', '--connect-timeout', '10', '--max-time', '80', '--max-filesize', '200000000',
    '--output', output, url], { timeout: 85000, stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 65536 });
}

// APKBUILD is checksum-bound data. Never source it or invoke its build hooks.
export async function fetchRecipeInputs(recipe, directory, { transfer = download } = {}) {
  const root = resolve(directory);
  if (!lstatSync(root).isDirectory() || lstatSync(root).isSymbolicLink()) throw Error('Unsafe source directory');
  const build = join(root, 'APKBUILD');
  if (!regular(build)) throw Error('Missing APKBUILD');
  const entries = parseRecipe(readFileSync(build), recipe);
  const distfiles = join(root, 'distfiles');
  mkdirSync(distfiles, { recursive: true });
  if (!lstatSync(distfiles).isDirectory() || lstatSync(distfiles).isSymbolicLink()) throw Error('Unsafe distfiles directory');
  for (const entry of entries) {
    const local = join(root, entry.file), target = join(distfiles, entry.file);
    const existing = regular(local) ? local : regular(target) ? target : null;
    if (existing) {
      if (await checksum(existing) !== entry.sha512) throw Error('Existing source SHA512 mismatch');
      continue;
    }
    const temporary = mkdtempSync(join(distfiles, '.source-check-'));
    try {
      let verified = false;
      for (const url of urls(entry.file)) {
        const output = join(temporary, 'download');
        try { transfer(url, output); } catch { continue; }
        if (!regular(output) || await checksum(output) !== entry.sha512) throw Error('Downloaded source SHA512 mismatch');
        renameSync(output, target);
        verified = true;
        break;
      }
      if (!verified) throw Error('Official source mirrors unavailable');
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }
  }
  return { checkedFiles: entries.length, sourceCodeExecuted: false, redistributionApproved: false };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [lockPath, inventoryPath, mirror, name] = process.argv.slice(2);
    const lock = JSON.parse(readFileSync(lockPath)), inventory = JSON.parse(readFileSync(inventoryPath));
    reconcileRecipeLock(lock, inventory);
    if (name === '--check') {
      console.log('LOCK_INVENTORY_CROSSCHECK_PASS');
    } else {
      const recipe = lock.recipes.find(item => item.sourcePackage === name);
      if (!recipe) throw Error('Unknown source recipe');
      console.log(JSON.stringify(await fetchRecipeInputs(recipe, join(mirror, name))));
    }
  } catch {
    console.error('DECLARED_SOURCE_FETCH_NOT_PROVEN');
    process.exitCode = 2;
  }
}
