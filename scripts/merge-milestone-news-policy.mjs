/** News selection uses provider paths, never a PR's title, labels or body. */
const positiveRoots = /^(src|server|shared|packages|plugins|contracts|deploy|public|supabase|scripts|services)\//;
const executable = /\.(?:[cm]?[jt]sx?|css|scss|sql|rs|py|sh|vue|svelte|html|ya?ml|json|toml|svg|webp|avif|png|woff2?)$/i;
const dependencyPath = /(?:^|\/)(?:package(?:-lock)?\.json|npm-shrinkwrap\.json|(?:pnpm-lock|yarn|bun|cargo|poetry|uv)\.lock(?:\.yaml)?|pnpm-lock\.yaml|Cargo\.toml|requirements[^/]*\.txt|go\.(?:mod|sum)|pyproject\.toml)$/i;
const bookkeeping = /(?:^|\/)(?:__tests__|tests?|fixtures?|docs|evidence|artifacts|licenses)(?:\/|$)|\.(?:test|spec)\.[^/]+$|^src\/data\/(?:controlCenterNews|milestoneNews|roadmapMergeReconciliation)\.json$|^public\/learning\/editorial\/news-milestone\.svg$/i;
const safePath = /^(?!.*(?:^|\/)\.\.(?:\/|$))[^\x00-\x1f\x7f]+$/u;
const dependencyAuxiliary = new Set([
  'scripts/harden-npm-toolchain.mjs', 'src/data/externalComponentInventory.ts',
  'docs/licenses/nodemailer-license-review.json',
]);
const gitSha = /^[a-f0-9]{40}$/;
const moment = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
export const INITIAL_NEWS_CHECKPOINT = Object.freeze({ number:1381, mergedAt:'2026-12-20T18:00:43Z' });

function time(iso) {
  const ms = Date.parse(iso);
  if (!moment.test(iso ?? '') || !Number.isFinite(ms)) throw Error('INVALID_NEWS_TIME');
  return ms;
}
function compare(a,b) { return time(a.merged_at) - time(b.merged_at) || a.number-b.number; }
function changedDirectives(patch) {
  if (typeof patch !== 'string') return [];
  return patch.split('\n').filter(l=>/^[+-]/.test(l) && !/^(?:---|\+\+\+)/.test(l))
    .map(l=>l.slice(1).trim()).filter(l=>l && !l.startsWith('#'));
}
const packageManifest = /(?:^|\/)package\.json$/i;
const dockerPath = /(?:^|\/)Dockerfile(?:\.[^/]+)?$/i;
const runtimeManifestKeys = new Set([
  'scripts', 'type', 'main', 'module', 'browser', 'exports', 'imports',
  'bin', 'files', 'workspaces', 'config', 'engines', 'publishConfig',
  'browserslist', 'sideEffects', 'os', 'cpu', 'libc', 'packageManager',
]);
const dependencyManifestKeys = new Set(['dependencies', 'devDependencies', 'peerDependencies', 'peerDependenciesMeta', 'optionalDependencies', 'bundledDependencies', 'bundleDependencies', 'overrides', 'resolutions']);
function manifestChangeKind(patch) {
  if (typeof patch !== 'string') return 'UNKNOWN';
  let dependency = false, ambiguous = false;
  const section = { before: null, after: null };
  for (const line of patch.split('\n')) {
    if (line.startsWith('@@')) { section.before = section.after = null; continue; }
    if (!/^[ +\-]/.test(line) || /^(?:---|\+\+\+)/.test(line)) continue;
    const value = line.slice(1);
    const top = /^  "([^"\\]+)"\s*:/.exec(value);
    const nested = /^ {4,}\S/.test(value);
    const old = line[0] !== '+';
    const next = line[0] !== '-';
    if (top) {
      if (line[0] !== ' ') {
        if (runtimeManifestKeys.has(top[1])) return 'RUNTIME';
        if (dependencyManifestKeys.has(top[1])) dependency = true;
        else ambiguous = true;
      }
      if (old) section.before = top[1];
      if (next) section.after = top[1];
    } else if (nested && line[0] !== ' ') {
      const key = old ? section.before : section.after;
      if (runtimeManifestKeys.has(key)) return 'RUNTIME';
      if (dependencyManifestKeys.has(key)) dependency = true;
      else ambiguous = true;
    } else if (!nested && value.trim()) {
      if (old) section.before = null;
      if (next) section.after = null;
    }
  }
  return dependency && !ambiguous ? 'DEPENDENCY' : 'UNKNOWN';
}
function dep(file) {
  if (packageManifest.test(file.filename)) return manifestChangeKind(file.patch) === 'DEPENDENCY';
  if (dependencyPath.test(file.filename) || dependencyAuxiliary.has(file.filename)) return true;
  const lines=changedDirectives(file.patch);
  return file.status === 'modified' && lines.length > 0 && (
    (dockerPath.test(file.filename) && lines.every(l=>/^FROM\s/i.test(l))) ||
    (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(file.filename) && lines.every(l=>/^(?:-\s*)?uses:\s/.test(l)))
  );
}
export function classifyNewsFiles(files) {
  if (!Array.isArray(files) || !files.length || files.some(f=>!f || typeof f.filename!=='string' || !safePath.test(f.filename))) {
    throw Error('NEWS_FILES_NOT_PROVEN');
  }
  const meaningful = files.filter(f=>!bookkeeping.test(f.filename));
  // Registry/lock updates may include their maintained tooling and inventory files.
  // Changes to other source still count, even when a dependency is also updated.
  if (meaningful.length && meaningful.every(dep)) return 'DEPENDENCY_ONLY';
  if (meaningful.some(f=>!dep(f) && ((packageManifest.test(f.filename) && manifestChangeKind(f.patch)==='RUNTIME') ||
      (dockerPath.test(f.filename) && (f.filename==='Dockerfile' || positiveRoots.test(f.filename)) && changedDirectives(f.patch).length > 0) ||
      (!packageManifest.test(f.filename) && positiveRoots.test(f.filename) && executable.test(f.filename)) ||
      /^(?:render\.yaml|\.github\/workflows\/[^/]+\.ya?ml)$/.test(f.filename)))) return 'ELIGIBLE';
  return 'MAINTENANCE_ONLY';
}
export async function nextRelevantNewsBatch({pulls,checkpoint,source,filesFor,interval=20,editorial=[]}) {
  if (!Array.isArray(editorial) || editorial.some(row=>!Number.isSafeInteger(row?.number) ||
      !gitSha.test(row.mergeSha ?? '') || !['material','low'].includes(row.publicInterest) ||
      !['verified','not-proven'].includes(row.securityRelevance) ||
      typeof row.publicEvidence !== 'string' || !/^https:\/\//.test(row.publicEvidence))) {
    throw Error('INVALID_NEWS_DEPENDENCY_REVIEW');
  }
  if (!Number.isSafeInteger(interval) || interval<1 || !Number.isSafeInteger(checkpoint?.number) ||
      !Number.isSafeInteger(source?.number) || !gitSha.test(source.merge_commit_sha ?? '')) throw Error('INVALID_NEWS_BOUNDARY');
  const start = { number:checkpoint.number, merged_at:checkpoint.mergedAt };
  time(start.merged_at); time(source.merged_at);
  const known = pulls.find(p=>p.number===source.number && p.base?.ref==='main' && p.merge_commit_sha===source.merge_commit_sha);
  if (!known || compare(known,source)!==0) throw Error('NEWS_SOURCE_NOT_PROVEN');
  const eligible=[];const mentions=[];const seen=new Set();
  for (const pr of pulls.filter(p=>p.merged_at && p.base?.ref==='main').sort(compare)) {
    if (compare(pr,start)<=0 || compare(pr,source)>0 || seen.has(pr.number)) continue;
    if (!Number.isSafeInteger(pr.number) || pr.number<1 || !gitSha.test(pr.merge_commit_sha ?? '')) throw Error('INVALID_NEWS_PR');
    seen.add(pr.number);
    const files=await filesFor(pr);
    const kind=classifyNewsFiles(files);
    if (kind==='DEPENDENCY_ONLY') {
      const row=editorial.find(entry=>entry.number===pr.number && entry.mergeSha===pr.merge_commit_sha);
      if (row && row.publicInterest==='material' && row.securityRelevance==='verified') mentions.push(pr);
    }
    if (kind!=='ELIGIBLE') continue;
    const paths=files.filter(f=>!bookkeeping.test(f.filename) && !dep(f)).map(f=>f.filename);
    const topicKeys = [
      ['compact', /(?:compact|blueprintoffer|pricing|product.catalog)/i],
      ['guidance', /(?:workbench|onboarding|chat.learning|prompt.intelligence)/i],
      ['learning', /(?:^|\/)(?:learning|videos|glossary|vocabulary)/i],
      ['resilience', /(?:recovery|restart|healthz|retry|idempotenc|replay)/i],
    ].filter(([,pattern])=>paths.some(p=>pattern.test(p))).map(([key])=>key);
    eligible.push({ ...pr, topicKeys });
    if (eligible.length===interval) return { count:interval,last:pr,batch:eligible,dependencyMentions:mentions };
  }
  return null;
}
