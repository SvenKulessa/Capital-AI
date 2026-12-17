import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(resolve(root, '.github/workflows/build-security.yml'), 'utf8');
const scanner = readFileSync(resolve(root, 'Dockerfile.security'), 'utf8');

function namedStep(name) {
  const marker = '      - name: ' + name + '\n';
  const start = workflow.indexOf(marker);
  assert.notEqual(start, -1, 'Missing step: ' + name);
  const tail = workflow.slice(start);
  const boundaries = ['\n      - name: ', '\n  publish_candidate:']
    .map(boundary => tail.indexOf(boundary, marker.length))
    .filter(position => position >= 0);
  return tail.slice(0, boundaries.length ? Math.min(...boundaries) : undefined);
}

test('BuildKit cache import is main-only and PR scanning still builds local images', () => {
  const build = namedStep('Build-Stufe ohne Installationswerkzeug bauen');
  const runtime = namedStep('Produktionsimage mit isoliertem Frontend-Build bauen');
  const setup = namedStep('GitHub-gehosteten BuildKit-Layer-Cache vorbereiten');
  assert.match(setup, /uses: docker\/setup-buildx-action@[0-9a-f]{40}/);
  for (const step of [build, runtime]) {
    assert.match(step, /uses: docker\/build-push-action@[0-9a-f]{40}/);
    assert.match(step, /context: \.\n/);
    assert.match(step, /pull: true/);
    assert.match(step, /load: true/);
    assert.match(step, /push: false/);
    assert.match(step, /cache-from: \$\{\{ github\.event_name == 'push' && github\.ref == 'refs\/heads\/main' && 'type=gha,scope=capital-ai-verified-build'/);
  }
  const validation = namedStep('Vollständige CI-Validation-Stage bauen');
  assert.match(validation, /target: ci-validation/);
  assert.match(validation, /push: false/);
  assert.doesNotMatch(validation, /cache-to:|continue-on-error:/);
  assert.match(build, /target: build/);
  assert.match(build, /tags: capital-ai-build:/);
  assert.match(runtime, /tags: capital-ai:/);
});

test('Buildx avoids v0.39.0 context/header regression with long Docker allowlist', () => {
  const setup = namedStep('GitHub-gehosteten BuildKit-Layer-Cache vorbereiten');
  const patterns = readFileSync(resolve(root, '.dockerignore'), 'utf8')
    .split(/\r?\n/).map(line => line.trim())
    .filter(line => line && !line.startsWith('#'));
  // docker/buildx#4209: v0.39.0 fails above 490 ignore patterns.
  // Do not change the allowlist or weaken any scan to address a builder transport bug.
  if (patterns.length > 490) {
    assert.match(setup, /\n          version: v0\.38\.2(?:\n|$)/);
  }
  assert.match(setup, /driver: docker-container/);
});

test('only trusted main push can export the shared BuildKit cache', () => {
  const build = namedStep('Build-Stufe ohne Installationswerkzeug bauen');
  const runtime = namedStep('Produktionsimage mit isoliertem Frontend-Build bauen');
  assert.doesNotMatch(build, /cache-to:/);
  assert.match(runtime, /cache-to: \$\{\{ github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/);
  assert.doesNotMatch(runtime, /ignore-error=true|cache-mode:\s*write/);
});

test('Required check, Trivy DB freshness, and scans remain in effect for every PR', () => {
  assert.match(workflow, /name: Docker Security Gate/);
  assert.match(workflow, /^  pull_request:/m);
  assert.match(workflow, /Quellcode, Secrets und Konfiguration scannen/);
  assert.match(workflow, /Build-Stufe auf Schwachstellen, Secrets und Lizenzen scannen/);
  assert.match(workflow, /Exaktes Image exportieren und scannen/);
  assert.match(workflow, /Runtime ohne Schreibrechte und Linux-Capabilities prüfen/);
  assert.match(scanner, /TRIVY_SKIP_DB_UPDATE=false/);
});
