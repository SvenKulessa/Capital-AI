// Local JSON discovery for agent clients: node scripts/agent-catalog.mjs [A|B|C|D|E|gesamt]
import { readAgentCatalog } from '../shared/agent-catalog.mjs';

const args = process.argv.slice(2);
const catalog = args.length <= 1 ? readAgentCatalog(args[0]) : null;
if (catalog) {
  console.log(JSON.stringify(catalog));
} else {
  console.error('Usage: node scripts/agent-catalog.mjs [A|B|C|D|E|gesamt]');
  process.exitCode = 2;
}
