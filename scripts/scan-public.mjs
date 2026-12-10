import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceAllowed = new Set([
  '.github/workflows/pages.yml','.gitignore','LICENSE','README.md','SECURITY.md','index.html','package.json','styles.css',
  'docs/DEPLOYMENT.md','docs/PROJECT_EVIDENCE.md',
  'public/_headers','scripts/build-static.mjs','scripts/dev-server.mjs','scripts/scan-public.mjs',
  'scripts/run-synthetic-workflow.mjs','scripts/write-workflow-evidence.mjs',
  'docs/WORKFLOW_RUN_EVIDENCE.json',
  'src/domain-final.mjs','src/domain-mvp-reference.mjs','src/lineup-export.mjs','src/public-app.mjs','src/public-store.mjs',
  'tests/public-store.test.mjs','tests/public-boundary.test.mjs'
]);
const deployAllowed = new Set(['.agtactics-generated','.nojekyll','_headers','index.html','styles.css','src/domain-final.mjs','src/domain-mvp-reference.mjs','src/lineup-export.mjs','src/public-app.mjs','src/public-store.mjs']);
const secretPatterns = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/u,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/u,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/u,
  /\bAIza[0-9A-Za-z_-]{30,}\b/u,
  /\bya29\.[0-9A-Za-z_-]{30,}\b/u,
  /\bsk-(?:live|proj|test)?[-_][A-Za-z0-9_-]{20,}\b/u
];
const forbiddenSources = [/src\/real-service\.mjs/iu,/src\/real-analytics\.mjs/iu,/src\/match-record-parser\.mjs/iu,/\/api\/real(?:-ops)?\//iu,/agt_logo\.png/iu,/sponsor_logo\.png/iu];
async function walk(dir, prefix = '') {
  const out = [];
  for (const entry of await readdir(path.join(root, dir), { withFileTypes: true })) {
    if (['.git','node_modules','dist','coverage'].includes(entry.name)) continue;
    const rel = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) out.push(...await walk(path.posix.join(dir, entry.name), rel)); else out.push(rel);
  }
  return out;
}
const sourceFiles = (await walk('')).sort();
const errors = [];
for (const rel of sourceFiles) {
  if (!sourceAllowed.has(rel)) errors.push(`not allowlisted: ${rel}`);
  if (/\.(?:xlsx?|xlsm|csv|jsonl|png|jpe?g|webp|gif|pdf|sqlite3?|db)$/iu.test(rel)) errors.push(`sensitive/binary file type excluded: ${rel}`);
  const body = await readFile(path.join(root, rel), 'utf8');
  for (const pattern of secretPatterns) if (pattern.test(body)) errors.push(`secret-like pattern in ${rel}`);
  for (const pattern of forbiddenSources) if (pattern.test(body)) errors.push(`private integration/asset reference in ${rel}`);
  if (/\/Users\/[^\s/]+|\/home\/[^\s/]+/u.test(body)) errors.push(`personal absolute path in ${rel}`);
}
let deployFiles = [];
try { deployFiles = await walk('dist'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
for (const rel of deployFiles) {
  if (!deployAllowed.has(rel)) errors.push(`deployment file not allowlisted: dist/${rel}`);
  if (/\.(?:xlsx?|xlsm|csv|jsonl|png|jpe?g|webp|gif|pdf|sqlite3?|db)$/iu.test(rel)) errors.push(`deployment contains excluded file type: dist/${rel}`);
  const body = await readFile(path.join(root,'dist',rel),'utf8');
  for (const pattern of secretPatterns) if (pattern.test(body)) errors.push(`secret-like pattern in dist/${rel}`);
  for (const pattern of forbiddenSources) if (pattern.test(body)) errors.push(`private integration/asset reference in dist/${rel}`);
  if (/\/Users\/[^\s/]+|\/home\/[^\s/]+/u.test(body)) errors.push(`personal absolute path in dist/${rel}`);
}
if (errors.length) { console.error(`PUBLIC_SOURCE_SCAN FAIL (${errors.length})\n${errors.map(x=>`- ${x}`).join('\n')}`); process.exitCode = 1; }
else console.log(`PUBLIC_SOURCE_SCAN PASS · ${sourceFiles.length} source files allowlisted · ${deployFiles.length} deploy files checked · no private integrations, local paths, secret-like literals, or personal/binary data patterns.`);
