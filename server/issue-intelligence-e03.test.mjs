import test from 'node:test';
import assert from 'node:assert/strict';
import { readIssueIntelligence } from './issue-intelligence.mjs';
const now = () => 1800000000000;
const page = url => Number(new URL(url).searchParams.get('page'));

test('E03: default E02 cap stays at ten; explicit integration limit stays bounded at sixteen', async () => {
  const pages = [];
  const readJson = async url => { pages.push(page(url)); return Array.from({ length: 100 }, () => ({ pull_request: {} })); };
  assert.equal((await readIssueIntelligence({ now, readJson })).reason, 'PAGINATION_LIMIT');
  assert.equal(pages.length, 10);
  pages.length = 0;
  assert.equal((await readIssueIntelligence({ now, readJson, maxPages: 16 })).reason, 'PAGINATION_LIMIT');
  assert.equal(pages.length, 16);
  pages.length = 0;
  for (const invalid of [0, 17, 1.5, '16']) {
    assert.equal((await readIssueIntelligence({ now, readJson, maxPages: invalid })).reason, 'INVALID_PAGE_LIMIT');
  }
  assert.equal(pages.length, 0);
});
