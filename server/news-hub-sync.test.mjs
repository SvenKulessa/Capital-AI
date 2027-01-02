import assert from 'node:assert';
import { dedupeKey, validateItem, toRow, checkIngestSecret } from './news-hub-sync.mjs';
const item={title:'Test',url:'https://example.com/a?utm_source=x',source:'example.com',category:'Agenten',summary:'Eigene deutsche Zusammenfassung mit Quelle.',chance:'Kleiner Pilot mit klarem Test und Kostenblick.',publishedAt:null,fetchedAt:'2027-01-02T04:00:00Z'};
assert.equal(validateItem(item),null);
assert.equal(dedupeKey(item.url),dedupeKey('https://example.com/a'));
assert.equal(toRow(item).published_at,null);
for (const status of [undefined,'review','draft','published']) { assert.equal(validateItem({...item,status}),null); assert.equal(toRow({...item,status}).status,'draft'); }
for (const status of ['drop','hidden','unexpected',null]) assert.notEqual(validateItem({...item,status}),null);
assert.notEqual(validateItem({...item,fetchedAt:'invalid'}),null);
assert.notEqual(validateItem({...item,url:'https://user:pass@example.com/'}),null);
assert.equal(checkIngestSecret(['s3cret'],'s3cret'),false);
assert.equal(validateItem({...item,publishedAt:'gestern'}),'publishedAt');
assert.equal(checkIngestSecret('s3cret','s3cret'),true);
assert.equal(checkIngestSecret('wrong','s3cret'),false);
console.log('news-hub-sync tests PASS');
