import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'www');
const NODE_MODULES = path.join(ROOT, 'node_modules');
const ALLOWED = new Set([
  '.html', '.js', '.css', '.png', '.jpg', '.jpeg', '.webp', '.svg',
  '.woff', '.woff2', '.ttf', '.ico', '.webmanifest'
]);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);

async function walkFiles(dir, prefix = '') {
  const output = [];
  let entries = [];
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return output; }
  for (const entry of entries) {
    const rel = path.posix.join(prefix, entry.name);
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) output.push(...await walkFiles(full, rel));
    else if (entry.isFile()) output.push({ rel, full, name: entry.name });
  }
  return output;
}

const digest = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

await fs.rm(WEB, { recursive: true, force: true });
await fs.mkdir(WEB, { recursive: true });

const rootEntries = await fs.readdir(ROOT, { withFileTypes: true });
const nestedAssets = await walkFiles(path.join(ROOT, 'assets'));
const sourceFiles = rootEntries.filter(entry =>
  entry.isFile() && ['.html', '.js', '.css', '.webmanifest'].includes(path.extname(entry.name).toLowerCase())
);
const sourceText = (await Promise.all(sourceFiles.map(entry => fs.readFile(path.join(ROOT, entry.name), 'utf8')))).join('\n');
const nestedByName = new Map();
for (const file of nestedAssets) {
  const list = nestedByName.get(file.name) || [];
  list.push(file);
  nestedByName.set(file.name, list);
}

const rootFilesCopied = [];
const duplicateRootImagesSkipped = [];
for (const entry of rootEntries) {
  if (!entry.isFile() || entry.name.startsWith('.')) continue;
  if (['index.ts', 'deno.json', 'vercel.json', 'wrangler.toml', 'package.json', 'package-lock.json'].includes(entry.name)) continue;
  const ext = path.extname(entry.name).toLowerCase();
  if (!ALLOWED.has(ext)) continue;

  // Many menu photos were copied twice: once at the root and once under assets/.
  // Keep the canonical nested file used by the UI and omit the identical root duplicate.
  if (IMAGE_EXTENSIONS.has(ext) && !['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].includes(entry.name)) {
    if (!sourceText.includes(entry.name)) {
      duplicateRootImagesSkipped.push(entry.name + ' (not referenced by app source)');
      continue;
    }
    const candidates = nestedByName.get(entry.name) || [];
    if (candidates.length) {
      const sourceBuffer = await fs.readFile(path.join(ROOT, entry.name));
      let identicalNestedCopy = false;
      for (const candidate of candidates) {
        const candidateBuffer = await fs.readFile(candidate.full);
        if (digest(sourceBuffer) === digest(candidateBuffer)) {
          identicalNestedCopy = true;
          break;
        }
      }
      if (identicalNestedCopy) {
        duplicateRootImagesSkipped.push(entry.name);
        continue;
      }
    }
  }

  await fs.copyFile(path.join(ROOT, entry.name), path.join(WEB, entry.name));
  rootFilesCopied.push(entry.name);
}

// Keep all runtime libraries on-device. No blocking Supabase CDN request and no
// icon-font failure when the phone has no internet connection.
const supabaseUmd = path.join(NODE_MODULES, '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.min.js');
const fontAwesomeCss = path.join(NODE_MODULES, '@fortawesome', 'fontawesome-free', 'css', 'all.min.css');
const fontAwesomeFonts = path.join(NODE_MODULES, '@fortawesome', 'fontawesome-free', 'webfonts');
await fs.access(supabaseUmd);
await fs.access(fontAwesomeCss);
await fs.access(fontAwesomeFonts);
await fs.copyFile(supabaseUmd, path.join(WEB, 'supabase.min.js'));
const fontAwesomeTarget = path.join(WEB, 'assets', 'vendor', 'fontawesome');
await fs.mkdir(path.join(fontAwesomeTarget, 'css'), { recursive: true });
await fs.copyFile(fontAwesomeCss, path.join(fontAwesomeTarget, 'css', 'all.min.css'));
await fs.cp(fontAwesomeFonts, path.join(fontAwesomeTarget, 'webfonts'), { recursive: true });

// The source website keeps its normal hosted scripts. The native Android package
// receives local assets in its staged www/ copy only.
const stagedIndex = path.join(WEB, 'index.html');
let html = await fs.readFile(stagedIndex, 'utf8');
const remoteSupabase = /<script\s+src=["']https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\.105\.0\/dist\/umd\/supabase\.min\.js["'][^>]*><\/script>\s*<script>\s*if\(!window\.supabase[\s\S]*?<\/script>/i;
if (!remoteSupabase.test(html)) throw new Error('Could not find the expected Supabase CDN loader and fallback in index.html.');
html = html.replace(remoteSupabase, '<script src="supabase.min.js" fetchpriority="high"></script>');
html = html.replace(/<link\s+rel=["']preload["']\s+as=["']script["']\s+href=["']https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\.105\.0\/dist\/umd\/supabase\.min\.js["'][^>]*>/i, '');
html = html.replace(/<script\s+async\s+src=["']https:\/\/cdn\.tailwindcss\.com["'][^>]*><\/script>/i, '');
const remoteFontAwesome = /<link\s+rel=["']stylesheet["']\s+href=["']https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/font-awesome\/6\.4\.0\/css\/all\.min\.css["'][^>]*>/i;
if (!remoteFontAwesome.test(html)) throw new Error('Could not find the Font Awesome CDN stylesheet in index.html.');
html = html.replace(remoteFontAwesome, '<link rel="stylesheet" href="assets/vendor/fontawesome/css/all.min.css">');
html = html.replace(/<link\s+rel=["']preconnect["']\s+href=["']https:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com)["'][^>]*>/gi, '');

const oldBackModule = '<script type="module" src="APP_BACK_NAVIGATION_V1.js"></script>';
if (html.includes(oldBackModule)) html = html.replace(oldBackModule, '<script defer src="APP_BACK_NAVIGATION_V1.js"></script>');
else html = html.replace(/<script\s+type=["']module["']\s+src=["']APP_BACK_NAVIGATION_V1\.js["'][^>]*><\/script>/i, '<script defer src="APP_BACK_NAVIGATION_V1.js"></script>');

const startupIndex = html.indexOf('APP_STARTUP_GATE_V55_11.js');
if (startupIndex < 0) throw new Error('Startup gate reference was not found.');
const startupStart = html.lastIndexOf('<script', startupIndex);
const startupEnd = html.indexOf('</script>', startupIndex);
if (startupStart < 0 || startupEnd < 0) throw new Error('Could not isolate startup gate script tag.');
html = html.slice(0, startupStart) + html.slice(startupEnd + '</script>'.length);
const androidRuntimeTag = '<script defer src="APP_ANDROID_LAYOUT_RUNTIME.js?v=55.12.0"></script>';
const startupRuntimeTag = '<script defer src="APP_STARTUP_GATE_V55_11.js?v=55.12.0"></script>';
if (!html.includes('APP_ANDROID_LAYOUT_RUNTIME.js')) {
  html = html.replace('</body>', androidRuntimeTag + '\n</body>');
}
if (!html.includes('APP_STARTUP_GATE_V55_11.js')) {
  html = html.replace('</body>', startupRuntimeTag + '\n</body>');
}
html = html.replaceAll("ALMOTAMAYIZ_ALASEEL_55_11_STARTUP_REPAIR","ALMOTAMAYIZ_ALASEEL_55_12_ANDROID_RUNTIME_REPAIR");
html = html.replace("const ASEEL_RELEASE_VERSION = '55.11.0';","const ASEEL_RELEASE_VERSION = '55.12.0';");
await fs.writeFile(stagedIndex, html, 'utf8');

// Resolve exactly the local files referenced by the web app shell for PWA parity.
const sw = await fs.readFile(path.join(ROOT, 'app-shell-sw.js'), 'utf8');
const precacheRefs = [...sw.matchAll(/new URL\('([^']+)', APP_BASE\)/g)]
  .map((m) => m[1].split('?')[0])
  .filter((p) => p && !p.startsWith('http'));

const copiedAliases = [];
for (const rel of precacheRefs) {
  if (rel === './' || rel.endsWith('/')) continue;
  const target = path.join(WEB, rel);
  try { await fs.access(target); continue; } catch {}

  const basename = path.basename(rel);
  const source = path.join(ROOT, basename);
  try { await fs.access(source); }
  catch { throw new Error('Missing source for app-shell asset: ' + rel + ' (expected root file ' + basename + ')'); }
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(source, target);
  copiedAliases.push(rel);
}

const docsDir = path.join(WEB, 'docs');
await fs.mkdir(docsDir, { recursive: true });
try {
  await fs.copyFile(path.join(ROOT, 'OWNER-OPERATIONS-HANDBOOK-AR.md'), path.join(docsDir, 'OWNER-OPERATIONS-HANDBOOK-AR.md'));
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
  rootFilesCopied: rootFilesCopied.length,
  duplicateRootImagesSkipped,
  copiedAliases,
  verifiedServiceWorkerAssets: precacheRefs.length,
  localSupabaseSdk: 'www/supabase.min.js',
  localFontAwesome: 'www/assets/vendor/fontawesome/css/all.min.css',
  stagedEntries: stagedEntries.length
}, null, 2));
