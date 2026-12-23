import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'www');
const ALLOWED = new Set([
  '.html', '.js', '.css', '.png', '.jpg', '.jpeg', '.webp', '.svg',
  '.woff', '.woff2', '.ttf', '.ico', '.webmanifest'
]);

await fs.rm(WEB, { recursive: true, force: true });
await fs.mkdir(WEB, { recursive: true });

const rootEntries = await fs.readdir(ROOT, { withFileTypes: true });
for (const entry of rootEntries) {
  if (!entry.isFile() || entry.name.startsWith('.')) continue;
  if (['index.ts', 'deno.json', 'vercel.json', 'wrangler.toml', 'package.json'].includes(entry.name)) continue;
  if (!ALLOWED.has(path.extname(entry.name).toLowerCase())) continue;
  await fs.copyFile(path.join(ROOT, entry.name), path.join(WEB, entry.name));
}

const sw = await fs.readFile(path.join(ROOT, 'app-shell-sw.js'), 'utf8');
const precacheRefs = [...sw.matchAll(/new URL\('([^']+)', APP_BASE\)/g)]
  .map((m) => m[1].split('?')[0])
  .filter((p) => p && !p.startsWith('http'));

const copiedAliases = [];
for (const rel of precacheRefs) {
  if (rel === './' || rel.endsWith('/')) continue;
  const target = path.join(WEB, rel);
  try {
    await fs.access(target);
    continue;
  } catch {}

  const basename = path.basename(rel);
  const source = path.join(ROOT, basename);
  try {
    await fs.access(source);
  } catch {
    throw new Error('Missing source for app-shell asset: ' + rel + ' (expected root file ' + basename + ')');
  }
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(source, target);
  copiedAliases.push(rel);
}

const docsDir = path.join(WEB, 'docs');
await fs.mkdir(docsDir, { recursive: true });
const handbookSource = path.join(ROOT, 'OWNER-OPERATIONS-HANDBOOK-AR.md');
try {
  await fs.copyFile(handbookSource, path.join(docsDir, 'OWNER-OPERATIONS-HANDBOOK-AR.md'));
} catch {}

const missing = [];
for (const rel of precacheRefs) {
  try { await fs.access(path.join(WEB, rel)); }
  catch { missing.push(rel); }
}
if (missing.length) throw new Error('Web asset staging incomplete: ' + missing.join(', '));

const stagedEntries = await fs.readdir(WEB, { recursive: true });
console.log(JSON.stringify({
  webDir: 'www',
  rootFilesCopied: rootEntries.filter((e) => e.isFile() && ALLOWED.has(path.extname(e.name).toLowerCase())).length,
  generatedAssetAliases: copiedAliases,
  verifiedServiceWorkerAssets: precacheRefs.length,
  stagedEntries: stagedEntries.length
}, null, 2));
