import { VOCABULARY_PUBLIC_COUNT } from './shared/vocabulary-metadata.mjs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { assertKnownPublicSourceInventory, enforcePublicBuildInventory } from './server/public-artifact-policy.mjs';
import {defineConfig, Plugin} from 'vite';
import { thirdPartyNoticesPlugin } from './scripts/license-evidence.mjs';
import { licenseEnginePlugin } from './scripts/license-engine.mjs';
import { handleAdvisorRequest } from './server/advisor.ts';
import { inspectChatBuddyKeys } from './server/chat-buddy-keys.mjs';
import { learnStatus } from './server/chat-buddy-learn.mjs';
import { PromptInjectionError } from './server/prompt-injection-guard.mjs';
import { createLimiter } from './server/http-security.mjs';
import homeEditorialEdition from './src/features/home/homeEditorialEdition.json' with { type: 'json' };
import { HOME_PUBLIC_DISPLAY_REVIEWS } from './src/features/home/homeEditorialRightsLedger.mjs';
import { HOME_GRAPHIC_OWNER_GRANTS } from './src/features/home/homeGraphicOwnerGrants.ts';
import { HOME_LEARNING_GRAPHICS } from './src/features/home/homeLearningGraphics.ts';
import { validateHomeEditorialAssets } from './src/features/home/validateHomeEditorialAssets.ts';

function publicArtifactInventoryPlugin(): Plugin {
  let publicDir: string;
  let outputDir: string;
  return {
    name: 'public-artifact-inventory',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir;
      outputDir = path.resolve(config.root, config.build.outDir);
    },
    async buildStart() { await assertKnownPublicSourceInventory(publicDir); },
    async writeBundle(_options, bundle) {
      await enforcePublicBuildInventory(outputDir, Object.keys(bundle));
    },
  };
}

function homeEditorialAssetsPlugin(): Plugin {
  let publicDir: string;
  return {
    name: 'home-editorial-assets',
    apply: 'build',
    configResolved(config) { publicDir = config.publicDir; },
    async buildStart() {
      await validateHomeEditorialAssets(homeEditorialEdition.stories, new Date().toISOString().slice(0, 10),
        publicDir, HOME_PUBLIC_DISPLAY_REVIEWS, HOME_GRAPHIC_OWNER_GRANTS, HOME_LEARNING_GRAPHICS);
    },
  };
}

// Check emitted static imports, not source imports: a cycle here can expose
// uninitialized cross-chunk bindings before the React bootstrap can catch them.
function chunkCycleGuard(): Plugin {
  return {
    name: 'chunk-cycle-guard',
    generateBundle(_options, bundle) {
      const visiting = new Set<string>();
      const visited = new Set<string>();
      const visit = (name: string, chain: string[]) => {
        if (visiting.has(name)) this.error(`Circular emitted chunk imports: ${[...chain, name].join(' -> ')}`);
        if (visited.has(name)) return;
        const chunk = bundle[name];
        if (!chunk || chunk.type !== 'chunk') return;
        visiting.add(name);
        for (const dependency of chunk.imports) visit(dependency, [...chain, name]);
        visiting.delete(name);
        visited.add(name);
      };
      for (const name of Object.keys(bundle)) visit(name, []);
      const chunks = Object.values(bundle).filter(chunk => chunk.type === 'chunk').map(chunk => ({
        fileName: chunk.fileName, bytes: Buffer.byteLength(chunk.code, 'utf8'),
        imports: chunk.imports, dynamicImports: chunk.dynamicImports,
      }));
      // Same uncompressed 500 kB threshold as Vite's default warning; do not hide regressions.
      for (const chunk of chunks) if (chunk.bytes > 500_000) {
        const emitted = bundle[chunk.fileName];
        if (emitted?.type === 'chunk') {
          // Bounded diagnostics: sizes and repository-relative source identifiers, no source text.
          const modules = Object.entries(emitted.modules).map(([id, module]) => ({
            source: id.replaceAll('\\', '/').match(/(?:^|\/)((?:src|shared|node_modules)\/[^?\u0000]+)(?:\?|$)/)?.[1] ?? '[other]',
            renderedLength: module.renderedLength,
          })).sort((a, b) => b.renderedLength - a.renderedLength).slice(0, 15);
          this.warn('Oversized chunk module contributions: ' + JSON.stringify(modules));
        }
        this.error(`JavaScript chunk exceeds 500 kB: ${chunk.fileName} (${chunk.bytes} bytes)`);
      }
      mkdirSync('security-reports', { recursive: true });
      writeFileSync('security-reports/bundle-evidence.json', JSON.stringify({
        schemaVersion: 1, scope: 'BUILD_CHUNK_GRAPH_NOT_RUNTIME_LATENCY', budgetBytes: 500_000,
        staticCycles: false, chunks,
      }, null, 2) + '\n');
    },
  };
}

function advisorApiPlugin(): Plugin {
  const allow = createLimiter(10);
  return {
    name: 'advisor-api-plugin',
    configureServer(server) {
      server.middlewares.use('/api/advisor', async (req, res) => {
        if (req.method === 'POST') {
          if (!allow()) { res.statusCode = 429; res.end('Rate limited'); return; }
          if (req.headers.origin !== 'http://127.0.0.1:3000' || req.headers['content-type']?.split(';')[0] !== 'application/json') { res.statusCode = 403; res.end('Forbidden'); return; }
          let bodyStr = '';
          let bodyBytes = 0;
          req.on('data', (chunk) => {
            bodyBytes += chunk.length;
            if (bodyBytes > 16384) { res.statusCode = 413; res.end('Payload too large'); req.destroy(); return; }
            bodyStr += chunk;
          });
          req.on('end', async () => {
            if (res.writableEnded) return;
            try {
              const payload = bodyStr ? JSON.parse(bodyStr) : { prompt: '' };
              const result = await handleAdvisorRequest(payload);
              res.setHeader('Content-Type', 'application/json');
              res.statusCode = 200;
              res.end(JSON.stringify(result));
            } catch (err: any) {
              res.setHeader('Content-Type', 'application/json');
              if (err instanceof PromptInjectionError) {
                res.statusCode = 422;
                res.end(JSON.stringify({ error: 'prompt_injection_blocked' }));
                return;
              }
              res.statusCode = 500;
              res.end(JSON.stringify({ error: 'Internal Server Error' }));
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end('Method Not Allowed');
      });
    },
  };
}

function chatBuddyKeyPlugin(): Plugin {
  return {
    name: 'chat-buddy-key-plugin',
    configureServer(server) {
      server.middlewares.use('/api/chat-buddy/keys', (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(inspectChatBuddyKeys(process.env)));
      });
      server.middlewares.use('/api/chat-buddy/learn', (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }
        const question = new URL(req.originalUrl || req.url || '/', 'http://127.0.0.1').searchParams.get('q') || '';
        learnStatus(process.cwd(), question).then((body) => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(body));
        }).catch(() => {
          res.statusCode = 503;
          res.end(JSON.stringify({ error: 'learn_unavailable' }));
        });
      });
    },
  };
}

export default defineConfig(() => {
  return {
    define: { __VOCABULARY_PUBLIC_COUNT__: JSON.stringify(VOCABULARY_PUBLIC_COUNT) },
    plugins: [react(), tailwindcss(), advisorApiPlugin(), chatBuddyKeyPlugin(), thirdPartyNoticesPlugin(), licenseEnginePlugin(), chunkCycleGuard(), homeEditorialAssetsPlugin(), publicArtifactInventoryPlugin()],
    // Separate only the leaf I18N data catalog, not React, Motion or shared runtime code.
    // Retain strict 500 kB chunk budget and acyclic module-graph validation.
    build: {
      sourcemap: false,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              // Isolate the Learning Hub video feature from the near-budget portal chunk.
              // Keep the 500 kB limit and emitted import-cycle guard unchanged.
              { name: 'learning-videos', test: /[/\\]src[/\\]features[/\\]learning[/\\]Learning(?:Videos|ComingSoonGraphic)\.tsx$/ },
              // Keep the public vocabulary projection separate from the Learning portal UI.
              // Its inputs are data-only; the existing metadata group is a one-way dependency.
              { name: 'learning-vocabulary-data', test: /[/\\]src[/\\]data[/\\](?:vocabularyData|repositoryVocabularyData)\.ts$/ },
              { name: 'vocabulary-metadata', test: /[/\\]shared[/\\]vocabulary-metadata\.mjs$/ },
              { name: 'i18n-landing-copy', test: /[/\\]src[/\\]i18n[/\\]landingSectionCopy\.ts$/ },
              { name: 'i18n-messages', test: /[/\\]src[/\\]i18n[/\\]messages\.ts$/ },
              // Three.js is a large but self-contained, lazy 3D dependency.
              // Keep it apart from the JaJa UI/GLB parser; the 500 kB budget
              // and emitted import-cycle guard still apply to every chunk.
              // Shader source/string modules are leaf dependencies of WebGL,
              // and can be independently cached without any renderer -> shader -> renderer cycle.
              { name: 'jaja-three-shaders', test: /[/\\]node_modules[/\\]three[/\\]src[/\\]renderers[/\\]shaders[/\\]/ },
              { name: 'jaja-three-renderer', test: /[/\\]node_modules[/\\]three[/\\]src[/\\]renderers[/\\]/ },
              { name: 'jaja-three-common', test: /[/\\]node_modules[/\\]three[/\\]src[/\\]/ },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: '127.0.0.1',
      allowedHosts: ['terminal.local'],
      cors: false,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
