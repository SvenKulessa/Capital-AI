// Generate provider-compatible turn files for the existing private Neural2 helper.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { parsePrivateNeural2Request } from '../../../server/social-media/google-neural2-tts.mjs';

const destination = process.argv[2];
if (!destination) throw Error('Usage: node podcast-requests.mjs OUTPUT_DIRECTORY');
const script = await readFile(new URL('./Konferenz.md', import.meta.url), 'utf8');
const candidateContentHash = createHash('sha256').update(script).digest('hex');
const speakers = new Map([
  ['Mira', 'H'], ['Jo', 'G'], ['Ada', 'H'], ['Lea', 'G'], ['Sam', 'H'],
]);
const turns = [...script.matchAll(/^\*\*([^*]+)\*\* — (.+)$/gm)];
if (!turns.length) throw Error('No speaker turns found');
await mkdir(resolve(destination), { recursive: true });
for (const [index, [, role, statement]] of turns.entries()) {
  const name = role.split(',')[0];
  const voice = speakers.get(name);
  if (!voice) throw Error('Unknown speaker: ' + name);
  const number = String(index + 1).padStart(2, '0');
  const request = {
    text: name + '. ' + statement,
    voice: 'de-DE-Neural2-' + voice,
    contentPackageId: 'universe7.roadmap.' + number,
    candidateContentHash,
  };
  parsePrivateNeural2Request(request);
  await writeFile(join(destination, number + '.json'), JSON.stringify(request, null, 2) + '\n', {flag:'wx',mode:0o600});
}
console.log(turns.length + ' validated speaker turns');
