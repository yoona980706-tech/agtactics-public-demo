import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const target = resolve(here, '..', 'docs', 'WORKFLOW_RUN_EVIDENCE.json');
const allowed = resolve(here, '..', 'docs') + '/';
if (!target.startsWith(allowed)) throw new Error('Evidence output escaped docs directory.');
const capture = [];
const original = console.log;
console.log = (...values) => capture.push(values.join(' '));
try { await import('./run-synthetic-workflow.mjs'); }
finally { console.log = original; }
const payload = JSON.parse(capture.join('\n'));
if (payload.approved !== false || payload.operatorReviewStatus !== 'pending' || payload.quarters.length !== 4 || !payload.duplicateBlocked || !payload.invalidRecordBlocked) throw new Error('Synthetic workflow acceptance check failed.');
await writeFile(target, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
console.log('Synthetic workflow evidence saved. Review status remains pending; no approval was recorded.');
