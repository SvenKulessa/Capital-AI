import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarizeSweTasks } from '../packages/benchmark-core/swe-task.mjs';

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    process.stdout.write('Usage: node scripts/swe-task-metrics.mjs <observations.json>\nOffline caller-supplied observations; no tests, providers or merges executed.\n');
  } else {
    try {
      if (args.length !== 1 || args[0].startsWith('-')) throw new TypeError();
      process.stdout.write(JSON.stringify(summarizeSweTasks(JSON.parse(readFileSync(args[0], 'utf8'))), null, 2) + '\n');
    } catch {
      // Do not echo arbitrary JSON, filesystem paths, error messages or private logs.
      process.stderr.write('INVALID_SWE_TASK_OBSERVATIONS\n');
      process.exitCode = 2;
    }
  }
}
