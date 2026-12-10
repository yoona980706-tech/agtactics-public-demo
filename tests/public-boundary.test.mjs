import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildLineupSvg } from '../src/lineup-export.mjs';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('public renderer rejects blocked or failed lineups', () => {
  const lineup = {formation:'4-3-3',quarters:[{quarter:1,assignments:[]}],reviewStatus:'blocked',validationStatus:'failed',complete:false};
  assert.throws(() => buildLineupSvg({lineup,quarter:1}), /검증 통과/u);
});

test('public app is client-only, blocks network connections, and carries no unapproved brand assets', async () => {
  const [html, app, store, lineup, headers, packageText] = await Promise.all([
    read('../index.html'), read('../src/public-app.mjs'), read('../src/public-store.mjs'), read('../src/lineup-export.mjs'), read('../public/_headers'), read('../package.json')
  ]);
  assert.match(html, /connect-src 'none'/u);
  assert.match(headers, /connect-src 'none'/u);
  assert.doesNotMatch(`${app}\n${store}\n${lineup}`, /\bfetch\s*\(|XMLHttpRequest|\/api\//u);
  assert.doesNotMatch(`${html}\n${app}\n${store}\n${lineup}`, /agt_logo\.png|sponsor_logo\.png|real-service\.mjs|real-analytics\.mjs/u);
  const packageData = JSON.parse(packageText);
  assert.equal(packageData.dependencies, undefined);
  assert.equal(packageData.devDependencies, undefined);
});
