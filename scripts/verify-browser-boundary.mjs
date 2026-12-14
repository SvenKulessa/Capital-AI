import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { publicContentFindings } from '../shared/public-content-boundary.mjs';

export const serverOnlyBrowserPatterns = [/GEMINI_API_KEY/, /OIDC_CLIENT_SECRET/, /SUPABASE_SECRET_KEY/, /SUPABASE_SERVICE_ROLE_KEY/, /sb_secret_/, /TELEGRAM_BOT_TOKEN/, /api\.telegram\.org/, /@google\/genai/, /handleAdvisorRequest/, /CAPITAL_AI_CONTROL_CENTER_NEWS@1/];

// Deterministic browser-boundary regression gate; complements the current Trivy secret scan.
export async function verifyBrowserBoundary(root = path.resolve('dist')) {
  let checked = 0;
  let executableDocuments = 0;
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) await visit(target);
      else {
        const extension = path.extname(entry.name).toLowerCase();
        if (!['.js', '.mjs', '.html', '.map', '.json', '.xml', '.svg', '.md', '.txt', '.css'].includes(extension)) continue;
        const script = extension === '.js' || extension === '.mjs';
        const bundle = script || extension === '.map';
        const executableDocument = bundle || extension === '.html';
        const source = await readFile(target, 'utf8'); checked++;
        if (executableDocument) executableDocuments++;
        if (executableDocument && serverOnlyBrowserPatterns.some(pattern => pattern.test(source))) throw new Error('Server-only symbol found in browser artifact: ' + path.relative(root, target));
        const findings = publicContentFindings(source, {surface: bundle ? 'bundle' : 'document'});
        if (findings.length) throw new Error('Public content boundary: ' + findings.join(',') + ' in ' + path.relative(root, target));
        if (script) {
          // Parse executable code: documentation strings may legitimately show process.env examples.
          const ast = ts.createSourceFile(target, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
          function inspect(node) {
            if ((ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'process' && node.name.text === 'env') ||
                (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'process' && ts.isStringLiteral(node.argumentExpression) && node.argumentExpression.text === 'env')) throw new Error('Executable process.env found in browser artifact');
            ts.forEachChild(node, inspect);
          }
          inspect(ast);
        }
      }
    }
  }
  await visit(root);
  if (!executableDocuments) throw new Error('No browser artifacts found');
  return { checked, status: 'PASS', scope: 'SERVER_BROWSER_BOUNDARY_NOT_FULL_SECRET_SCAN' };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await verifyBrowserBoundary()));
}
