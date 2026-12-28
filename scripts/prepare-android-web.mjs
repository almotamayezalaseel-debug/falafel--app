import fs from 'node:fs/promises';
import path from 'node:path';
import { transformSync } from 'esbuild';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'www');
const NODE_MODULES = path.join(ROOT, 'node_modules');
const ALLOWED = new Set([
  '.html', '.js', '.css', '.png', '.jpg', '.jpeg', '.webp', '.svg',
  '.woff', '.woff2', '.ttf', '.ico', '.webmanifest'
]);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);

await fs.rm(WEB, { recursive: true, force: true });
await fs.mkdir(WEB, { recursive: true });

const rootEntries = await fs.readdir(ROOT, { withFileTypes: true });
const rootFilesCopied = [];
const duplicateRootImagesSkipped = [];
for (const entry of rootEntries) {
  if (!entry.isFile() || entry.name.startsWith('.')) continue;
  if (['index.ts', 'deno.json', 'vercel.json', 'wrangler.toml', 'package.json', 'package-lock.json'].includes(entry.name)) continue;
  const ext = path.extname(entry.name).toLowerCase();
  if (!ALLOWED.has(ext)) continue;

  // Every UI photo is referenced through its canonical assets/ path. Keeping a
  // second root-level copy doubled the APK size. The three launcher/touch icons
  // remain at the root; legacy bare image paths are remapped by the Android UI shim.
  if (IMAGE_EXTENSIONS.has(ext) && !['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].includes(entry.name)) {
    duplicateRootImagesSkipped.push(entry.name + ' (canonical nested asset only)');
    continue;
  }

  await fs.copyFile(path.join(ROOT, entry.name), path.join(WEB, entry.name));
  rootFilesCopied.push(entry.name);
}

// These three files control the critical native startup/gesture paths. Copy them
// explicitly so staging cannot silently retain a stale or missing bundle.
for (const runtime of [
  'APP_SWIPE_NAVIGATION_V1.js',
  'APP_ANDROID_STARTUP_STABILITY_V1.js',
  'APP_MENU_IMAGE_LIVE_SYNC_V1.js'
]) {
  const source = path.join(ROOT, runtime);
  const target = path.join(WEB, runtime);
  await fs.access(source);
  await fs.copyFile(source, target);
  if (!rootFilesCopied.includes(runtime)) rootFilesCopied.push(runtime);
}

// Keep all runtime libraries on-device. No blocking Supabase CDN request and no
// icon-font failure when the phone has no internet connection.
const fontAwesomeCss = path.join(NODE_MODULES, '@fortawesome', 'fontawesome-free', 'css', 'all.min.css');
const fontAwesomeFonts = path.join(NODE_MODULES, '@fortawesome', 'fontawesome-free', 'webfonts');
await fs.access(fontAwesomeCss);
await fs.access(fontAwesomeFonts);
const fontAwesomeTarget = path.join(WEB, 'assets', 'vendor', 'fontawesome');
await fs.mkdir(path.join(fontAwesomeTarget, 'css'), { recursive: true });
await fs.copyFile(fontAwesomeCss, path.join(fontAwesomeTarget, 'css', 'all.min.css'));
await fs.cp(fontAwesomeFonts, path.join(fontAwesomeTarget, 'webfonts'), { recursive: true });

// The source website keeps its normal hosted scripts. The native Android package
// receives local assets in its staged www/ copy only.
const manifestPath = path.join(WEB, 'manifest.webmanifest');
const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
manifest.version = '55.16.0';
manifest.description = String(manifest.description || '').replace(/الإصدار [0-9.]+/, 'الإصدار 55.16.0');
await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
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

// Apply a fresh Android cache namespace and version marker to the staged HTML only.
html = html.replaceAll('55.15.0', '55.16.0');

const oldBackModule = '<script type="module" src="APP_BACK_NAVIGATION_V1.js"></script>';
if (html.includes(oldBackModule)) html = html.replace(oldBackModule, '<script defer src="APP_BACK_NAVIGATION_V1.js"></script>');
else html = html.replace(/<script\s+type=["']module["']\s+src=["']APP_BACK_NAVIGATION_V1\.js["'][^>]*><\/script>/i, '<script defer src="APP_BACK_NAVIGATION_V1.js"></script>');

const startupIndex = html.indexOf('APP_STARTUP_GATE_V55_11.js');
if (startupIndex < 0) throw new Error('Startup gate reference was not found.');
const startupStart = html.lastIndexOf('<script', startupIndex);
const startupEnd = html.indexOf('</script>', startupIndex);
if (startupStart < 0 || startupEnd < 0) throw new Error('Could not isolate startup gate script tag.');
html = html.slice(0, startupStart) + html.slice(startupEnd + '</script>'.length);
const androidRuntimeTag = '<script defer src="APP_ANDROID_LAYOUT_RUNTIME.js?v=55.16.0"></script>';
const startupRuntimeTag = '<script defer src="APP_STARTUP_GATE_V55_11.js?v=55.16.0"></script>';
if (!html.includes('APP_ANDROID_LAYOUT_RUNTIME.js')) {
  html = html.replace('</body>', androidRuntimeTag + '\n</body>');
}
if (!html.includes('APP_STARTUP_GATE_V55_11.js')) {
  html = html.replace('</body>', startupRuntimeTag + '\n</body>');
}

const safeInteractionsTag = '<script defer src="APP_ANDROID_SAFE_INTERACTIONS.js?v=55.16.0"></script>';
if (!html.includes('APP_ANDROID_SAFE_INTERACTIONS.js')) {
  html = html.replace('</body>', safeInteractionsTag + '\n</body>');
}
const startupStabilityTag = '<script defer src="APP_ANDROID_STARTUP_STABILITY_V1.js?v=55.16.0"></script>';
if (!html.includes('APP_ANDROID_STARTUP_STABILITY_V1.js')) {
  html = html.replace('</body>', startupStabilityTag + '\n</body>');
}
html = html.replaceAll("ALMOTAMAYIZ_ALASEEL_55_11_STARTUP_REPAIR","ALMOTAMAYIZ_ALASEEL_55_16_QA_READINESS");
html = html.replace("const ASEEL_RELEASE_VERSION = '55.15.0';","const ASEEL_RELEASE_VERSION = '55.16.0';");

const androidJsTarget = 'chrome69';
const CHROME69_POLYFILLS = "(function (root) {\n  'use strict';\n  if (typeof root.globalThis === 'undefined') root.globalThis = root;\n  if (typeof Object.fromEntries !== 'function') Object.fromEntries = function (entries) {\n    var result = {}; var iterator = entries[Symbol.iterator](); var step;\n    while (!(step = iterator.next()).done) {\n      var pair = step.value;\n      if (!pair || typeof pair.length !== 'number' || pair.length < 2) throw new TypeError('Iterator value is not an entry object');\n      Object.defineProperty(result, pair[0], { value: pair[1], enumerable: true, writable: true, configurable: true });\n    } return result;\n  };\n  if (typeof Promise.allSettled !== 'function') Promise.allSettled = function (values) {\n    return Promise.all(Array.from(values, function (value) {\n      return Promise.resolve(value).then(\n        function (result) { return { status: 'fulfilled', value: result }; },\n        function (reason) { return { status: 'rejected', reason: reason }; }\n      );\n    }));\n  };\n  if (!Array.prototype.flat) Object.defineProperty(Array.prototype, 'flat', { configurable: true, writable: true, value: function (depth) {\n    var maxDepth = depth === undefined ? 1 : Math.max(0, Number(depth) || 0); var output = [];\n    function visit(items, level) { for (var i = 0; i < items.length; i++) { var value = items[i]; if (Array.isArray(value) && level > 0) visit(value, level - 1); else output.push(value); } }\n    visit(this, maxDepth); return output;\n  }});\n  if (!String.prototype.matchAll) Object.defineProperty(String.prototype, 'matchAll', { configurable: true, writable: true, value: function (expression) {\n    var input = String(this); var source = expression instanceof RegExp ? expression.source : String(expression);\n    var flags = expression instanceof RegExp ? expression.flags : ''; if (flags.indexOf('g') < 0) flags += 'g';\n    var matcher = new RegExp(source, flags); var matches = []; var match;\n    while ((match = matcher.exec(input)) !== null) { matches.push(match); if (match[0] === '') matcher.lastIndex++; }\n    return matches[Symbol.iterator]();\n  }});\n  if (root.AbortSignal && typeof root.AbortSignal.timeout !== 'function' && root.AbortController) {\n    root.AbortSignal.timeout = function (milliseconds) { var controller = new root.AbortController(); root.setTimeout(function () { controller.abort(); }, Math.max(0, Number(milliseconds) || 0)); return controller.signal; };\n  }\n})(typeof self !== 'undefined' ? self : window);";
let transpiledInlineScripts = 0;
html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (whole, attributes, source) => {
  if (/\bsrc\s*=/.test(attributes)) return whole;
  const declaredType = (attributes.match(/\btype\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
  const type = declaredType.toLowerCase().trim();
  if (type && !['text/javascript', 'application/javascript', 'module'].includes(type)) return whole;
  const compiled = transformSync(source, {
    loader: 'js',
    target: androidJsTarget,
    legalComments: 'none'
  }).code;
  transpiledInlineScripts++;
  return '<script' + attributes + '>' + compiled + '</script>';
});
if (!/name=["']aseel-android-js-target["']/.test(html)) {
  html = html.replace(/<head\b[^>]*>/i, head => head +
    '\n<meta name="aseel-android-js-target" content="chrome69">' +
    '\n<script id="aseel-chrome69-polyfills">' + CHROME69_POLYFILLS + '</script>');
}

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


const stagedJavaScriptFiles = [];
const collectJavaScriptFiles = async (directory) => {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await collectJavaScriptFiles(file);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.js')) stagedJavaScriptFiles.push(file);
  }
};
await collectJavaScriptFiles(WEB);
stagedJavaScriptFiles.sort();
for (const file of stagedJavaScriptFiles) {
  const original = await fs.readFile(file, 'utf8');
  const compiled = transformSync(original, {
    loader: 'js',
    target: androidJsTarget,
    legalComments: 'none'
  }).code;
  const workerPrelude = ['app-shell-sw.js', 'firebase-messaging-sw.js'].includes(path.basename(file))
    ? CHROME69_POLYFILLS + '\n'
    : '';
  await fs.writeFile(file, workerPrelude + compiled, 'utf8');
}
console.log(JSON.stringify({
  androidJavaScriptTarget: androidJsTarget,
  inlineScriptsTranspiled: transpiledInlineScripts,
  externalScriptsTranspiled: stagedJavaScriptFiles.length
}, null, 2));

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
