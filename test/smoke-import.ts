import * as fs from 'node:fs';
import * as path from 'node:path';
import { importCollection } from '../src/import-export/importer';
import { toRequestLab } from '../src/import-export/importer';
import { COLLECTION_FORMAT } from '../src/store/schema';

async function main() {
  const fixture = path.join(__dirname, 'fixtures', 'sample.postman_collection.json');

  // Raw converter output inspection
  const raw = JSON.parse(fs.readFileSync(fixture, 'utf8'));
  const { postmanToBruno } = await import('../src/converters');
  const brunoOut = await postmanToBruno(raw);
  console.log('=== raw postmanToBruno output ===');
  console.log('top-level keys:', Object.keys(brunoOut));
  console.log('items type:', Array.isArray(brunoOut.items) ? `array[${brunoOut.items.length}]` : typeof brunoOut.items);
  console.log('collection?.items?', brunoOut.collection ? Object.keys(brunoOut.collection) : 'no .collection');
  console.log(JSON.stringify(brunoOut, null, 2).slice(0, 800));

  const { collection, warnings } = await importCollection({ format: 'postman', filePath: fixture, name: 'Sample API' });

  console.log('=== Import smoke test ===');
  console.log('format     :', collection.format);
  console.log('name       :', collection.name);
  console.log('items      :', collection.items.length);
  console.log('warnings   :', warnings.length);

  const ok = (cond: boolean, label: string) => console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`);

  ok(collection.format === COLLECTION_FORMAT, 'collection format is requestlab-collection');
  ok(collection.name === 'Sample API', 'collection name preserved');
  ok(collection.items.length === 3, `expected 3 top-level items, got ${collection.items.length}`);

  // Locate the folder
  const folder = collection.items.find((i) => i.type === 'folder');
  ok(!!folder, 'folder imported');
  ok(folder && folder.items.length === 1, 'folder has 1 child');

  // Locate the GET request
  const getReq = collection.items.find((i) => i.type === 'http-request' && (i as any).request?.method === 'GET');
  ok(!!getReq, 'GET request imported');

  // Round-trip back to Bruno shape
  const bruno = toRequestLab(collection, collection.name);
  ok(bruno.uid === collection.uid, 'uid round-trips');

  console.log('\nSample item tree:');
  console.log(JSON.stringify(collection.items.map((i) => ({ name: i.name, type: i.type })), null, 2));

  console.log('\nAll checks completed.');
}

main().catch((err) => {
  console.error('SMOKE TEST FAILED:', err);
  process.exit(1);
});
