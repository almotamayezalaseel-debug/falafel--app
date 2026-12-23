import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'www');
const ALLOWED = new Set(['.html','.js','.css','.png','.jpg','.jpeg','.webp','.svg','.woff','.woff2','.ttf','.ico','.webmanifest','.json']);
const EXCLUDED_DIRS = new Set(['.git','.github','node_modules','android','www','dist','coverage','.vercel','.next','scripts','native','supabase','docs']);

await fs.rm(WEB, { recursive: true, force: true });
await fs.mkdir(WEB, { recursive: true });

async function copyWebTree(source, destination, relative = '') {
  const entries = await fs.readdir(source, { withFileTypes: true });
  for (const entry of entries) {
    if (!relative && entry.name.startsWith('.')) continue;
    if (entry.isDirectory() && EXCLUDED_DIRS.has(entry.name)) continue;
    const from = path.join(source, entry.name);
    const rel = path.join(relative, entry.name);
    const to = path.join(destination, rel);
    if (entry.isDirectory()) {
      await fs.mkdir(to, { recursive: true });
      await copyWebTree(from, destination, rel);
    } else if (entry.isFile() && ALLOWED.has(path.extname(entry.name).toLowerCase())) {
      if (['package.json','package-lock.json','deno.json'].includes(entry.name)) continue;
      await fs.mkdir(path.dirname(to), { recursive: true });
      await fs.copyFile(from, to);
    }
  }
}

await copyWebTree(ROOT, WEB);

// Keep the owner handbook available before resolving Service Worker precache refs.
const handbook = path.join(ROOT, 'docs', 'OWNER-OPERATIONS-HANDBOOK-AR.md');
try {
  const content = await fs.readFile(handbook);
  await fs.mkdir(path.join(WEB, 'docs'), { recursive: true });
  await fs.writeFile(path.join(WEB, 'docs', 'OWNER-OPERATIONS-HANDBOOK-AR.md'), content);
} catch {}

const swPath = path.join(ROOT, 'app-shell-sw.js');
const sw = await fs.readFile(swPath, 'utf8');
const refs = [...sw.matchAll(/new URL\('([^']+)', APP_BASE\)/g)]
  .map((m) => m[1].split('?')[0])
  .filter((p) => p && !p.startsWith('http') && p !== './');

async function findByBasename(basename, dir = ROOT, relative = '') {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory() && !EXCLUDED_DIRS.has(entry.name)) {
      const found = await findByBasename(basename, path.join(dir, entry.name), path.join(relative, entry.name));
      if (found) return found;
    } else if (entry.isFile() && entry.name === basename) {
      return path.join(dir, entry.name);
    }
  }
  return null;
}

const aliases = [];
for (const rel of refs) {
  const dest = path.join(WEB, rel);
  try { await fs.access(dest); continue; } catch {}
  const candidate = await findByBasename(path.basename(rel));
  if (!candidate) throw new Error('Missing Service Worker asset: ' + rel);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.copyFile(candidate, dest);
  aliases.push(rel);
}

const missing = [];
for (const rel of refs) {
  try { await fs.access(path.join(WEB, rel)); }
  catch { missing.push(rel); }
}
if (missing.length) throw new Error('Android web staging incomplete: ' + missing.join(', '));

console.log(JSON.stringify({
  webDir: 'www',
  preservedNestedAssets: true,
  aliases,
  verifiedServiceWorkerAssets: refs.length,
  stagedEntries: (await fs.readdir(WEB, { recursive: true })).length
}, null, 2));
