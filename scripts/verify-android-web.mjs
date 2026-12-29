import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

const ROOT = path.resolve(process.cwd());
const WEB = path.join(ROOT, 'www');
const fail = (message) => { throw new Error(message); };
const exists = async (file) => { try { await fs.access(file); return true; } catch { return false; } };
const indexPath = path.join(WEB, 'index.html');
if (!await exists(indexPath)) fail('www/index.html is missing.');
const html = await fs.readFile(indexPath, 'utf8');
const sourceHtml = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');

for (const file of [
  'supabase.min.js',
  'APP_BACK_NAVIGATION_V1.js',
  'APP_ANDROID_LAYOUT_RUNTIME.js',
  'APP_STARTUP_GATE_V55_11.js',
  'APP_ANDROID_SAFE_INTERACTIONS.js',
  'APP_ANDROID_STARTUP_STABILITY_V1.js',
  'APP_MENU_IMAGE_LIVE_SYNC_V1.js',
  'APP_SHARED_CLOUD_SYNC_V57.js',
  'APP_ORDER_FEE_PREVIEW_V57.js',
  'APP_ANDROID_UPDATER.js',
  'APP_NATIVE_SCREEN_SECURITY.js',
  'assets/vendor/fontawesome/css/all.min.css',
  'icon-192.png',
  'icon-512.png'
]) {
  if (!await exists(path.join(WEB, file))) fail('Android web bundle is missing: ' + file);
}

if (html.includes('cdn.jsdelivr.net/npm/@supabase/supabase-js') || html.includes('document.write(\'<script src="https://unpkg.com/@supabase')) {
  fail('Android package still depends on the remote Supabase CDN loader.');
}
if (html.includes('cdn.tailwindcss.com')) fail('Android package still loads Tailwind from the network.');
if (html.includes('cdnjs.cloudflare.com/ajax/libs/font-awesome')) fail('Android package still loads Font Awesome from the network.');
if (html.includes('images.unsplash.com')) fail('Android package still contains remote Unsplash photos.');
if (html.includes('<script type="module" src="APP_BACK_NAVIGATION_V1.js"')) {
  fail('Android back-navigation runtime is still loaded as a module.');
}

const layoutIndex = html.indexOf('APP_ANDROID_LAYOUT_RUNTIME.js');
const startupIndex = html.indexOf('APP_STARTUP_GATE_V55_11.js');
const safeInteractionsIndex = html.indexOf('APP_ANDROID_SAFE_INTERACTIONS.js');
const updaterIndex = html.indexOf('APP_ANDROID_UPDATER.js');
if (layoutIndex < 0 || startupIndex < 0 || updaterIndex < 0 || safeInteractionsIndex < 0) fail('Android runtime scripts are incomplete.');
if (!(updaterIndex < layoutIndex && layoutIndex < startupIndex && startupIndex < safeInteractionsIndex)) {
  fail('Android layout/startup scripts are not ordered after the application runtime.');
}
const brokenWorkerSelector = String.raw`querySelector('.space-y-1\.5')`;
if (html.includes(brokenWorkerSelector)) {
  fail('Invalid or fragile utility-class selector remains.');
}
if (!sourceHtml.includes('sidebar.querySelector') || !sourceHtml.includes('[class~="space-y-1.5"]')) {
  fail('Worker-wallet sidebar selector fix is missing.');
}
if (!sourceHtml.includes('id="v39-forgot-password-button"')) {
  fail('Customer forgot-password control needs a stable ID for login/register mode switching.');
}
if (!sourceHtml.includes("CATEGORIES.filter(cat=>cat.id!=='ramadan-day'||ramadanIsOpen())")) {
  fail('Closed Ramadan category is still exposed in customer navigation.');
}
if (!html.includes('#v40-restaurant-status{display:block!important;')) {
  fail('The customer service-availability banner is still hidden.');
}

const hoursStart = sourceHtml.indexOf('/* V47: editable Asia/Aden store schedule');
const hoursEnd = sourceHtml.indexOf('</script>', hoursStart);
if (hoursStart < 0 || hoursEnd < 0) fail('Shared store-hours controller is missing.');
const hoursRuntime = sourceHtml.slice(hoursStart, hoursEnd);
if (/KEYS\.(?:sync|trial|override|ownerOverride|prelaunchReleased)/.test(hoursRuntime)) {
  fail('Store-hours Data API calls must use only the three existing app_settings keys permitted by RLS.');
}
if (!hoursRuntime.includes("const KEYS={config:'restaurant_hours_config',mode:'restaurant_hours_mode',status:'restaurant_status'};")) {
  fail('Store-hours cloud keys do not match the existing RLS allow-list.');
}
for (const required of [
  "function normalizeStoreStatus(value)",
  "storeStatus=normalizeStoreStatus(read(LS.status,'auto'))",
  "trialMode=false",
  'id="v47-enable-auto-hours"',
  "window.v47IsServiceAvailable=()=>calcOpen()",
  "storeStatus==='auto'?'auto':'manual'",
  "const PRELAUNCH_OPEN_LOCK='alaseel_prelaunch_open_lock_v1'",
  "PRELAUNCH_OWNER_RELEASED='alaseel_prelaunch_open_owner_released_v2'",
  "PRELAUNCH_TRIAL_MIGRATED='alaseel_prelaunch_open_trial_migrated_v2'",
  "function prelaunchOpenLocked()",
  "function releasePrelaunchOpenLock()",
  "storeStatus='open';mode='manual';manualOpen=true",
  "window.v47PrelaunchOpenLocked=prelaunchOpenLocked",
  "if(prelaunchOpenLocked())storeStatus='open'"
]) {
  if (!hoursRuntime.includes(required)) fail('Pre-launch availability and schedule controls are incomplete: ' + required);
}
if (hoursRuntime.includes("storeStatus='always_open'") ||
    hoursRuntime.includes("value=\"always_open\"") ||
    hoursRuntime.includes('الوضع الافتراضي: الخدمة متاحة دائماً')) {
  fail('Always-open trial mode is still a customer-facing default.');
}
if (!sourceHtml.includes('v546-prepare-sync') || !sourceHtml.includes('v546-pending-details') ||
    !sourceHtml.includes('window.v546GetPendingDetails=pendingDetails') ||
    !sourceHtml.includes('لا توجد تغييرات جديدة للمزامنة')) {
  fail('Owner full-sync preflight, exact pending IDs or no-op messaging is missing.');
}
if (!sourceHtml.includes('window.v546SyncProgressItem') || !sourceHtml.includes('v546-progress-eta')) {
  fail('Live sync item progress and remaining-time feedback are incomplete.');
}
if (!sourceHtml.includes('prelaunchTrialReleasedByOwner:true') ||
    !sourceHtml.includes('remoteConfigValue?.prelaunchTrialReleasedByOwner===true') ||
    !sourceHtml.includes('write(PRELAUNCH_OWNER_RELEASED,true)') ||
    !sourceHtml.includes('releasePrelaunchOpenLock()') ||
    sourceHtml.includes('remoteConfigValue?.prelaunchOpenReleased===true') ||
    sourceHtml.includes('KEYS.prelaunchReleased')) {
  fail("The owner's explicit prelaunch-to-schedule decision is not synchronized through the versioned owner-release marker and existing public hours config.");
}
if (!sourceHtml.includes("update({available:false})") ||
    !sourceHtml.includes('removed menu item remains pending')) {
  fail('Removed menu items are not safely disabled and verified in shared cloud data.');
}
const statusNormalizerMatch = hoursRuntime.match(/function normalizeStoreStatus\(value\)\{[^}]*\}/);
if (!statusNormalizerMatch) fail('Service status normalization function is missing.');
const statusNormalizer = vm.runInNewContext(
  '(' + statusNormalizerMatch[0].replace('function normalizeStoreStatus(value)', 'function(value)') + ')'
);
const statusCases = [
  ['open', 'open'],
  ['closed', 'closed'],
  ['maintenance', 'closed'],
  ['paused_additions', 'closed'],
  ['always_open', 'auto'],
  ['auto', 'auto'],
  ['unknown', 'auto']
];
for (const [input, expected] of statusCases) {
  const actual = statusNormalizer(input);
  if (actual !== expected) fail('Service status normalization mismatch: ' + input + ' => ' + actual + ', expected ' + expected);
}
const legacyHoursNormalized =
  hoursRuntime.includes("if(String(storeStatus).toLowerCase()==='always_open')") &&
  hoursRuntime.includes("if(storeStatus==='open'){mode='manual';manualOpen=true;return true;}") &&
  hoursRuntime.includes("if(['closed','maintenance','paused_additions'].includes(storeStatus))return false;") &&
  hoursRuntime.includes("function prelaunchOpenLocked(){return read(PRELAUNCH_OPEN_LOCK,false)===true&&read(PRELAUNCH_OWNER_RELEASED,false)!==true;}") &&
  hoursRuntime.includes("function releasePrelaunchOpenLock(){write(PRELAUNCH_OWNER_RELEASED,true);write(PRELAUNCH_OPEN_RELEASED,true);write(PRELAUNCH_OPEN_LOCK,false);}");
if (!legacyHoursNormalized) fail('Legacy status normalization, manual open/closed behavior or owner-only trial release is incomplete.');
if (!sourceHtml.includes("banner.textContent=open?'مفتوح':'مغلق'") ||
    sourceHtml.includes('الخدمة متاحة بقرار الإدارة') ||
    sourceHtml.includes('الخدمة متاحة حسب الجدول')) {
  fail('Customer-facing service status must show only مفتوح or مغلق.');
}

const backNavigation = await fs.readFile(path.join(ROOT, 'APP_BACK_NAVIGATION_V1.js'), 'utf8');
if (!backNavigation.includes("if (root.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.installed) return;")) {
  fail('Legacy back handlers are not guarded against duplicate Android routing.');
}

const safeInteractions = await fs.readFile(path.join(ROOT, 'APP_ANDROID_SAFE_INTERACTIONS.js'), 'utf8');
const startupStability = await fs.readFile(path.join(ROOT, 'APP_ANDROID_STARTUP_STABILITY_V1.js'), 'utf8');
if (!startupStability.includes('quietWindowMs: 12000') ||
    !startupStability.includes('state.applyAuthMode = applyAuthMode') ||
    !startupStability.includes('aseel:native-startup-idle') ||
    !startupStability.includes('aseel-sidebar-open') ||
    !startupStability.includes('body.extra20-chat-mode') ||
    !startupStability.includes('auth-pass-confirm-wrap') ||
    !startupStability.includes('aseel-chat-close')) {
  fail('Native startup stability, drawer chrome, assistant composer and login/register separation are missing.');
}
if (!safeInteractions.includes('55.16.0') ||
    !safeInteractions.includes('root.switchTab = safeSwitchTab') ||
    !safeInteractions.includes("root.addEventListener('aseel:android-back', onBackEvent, true)") ||
    !safeInteractions.includes('doc.body.appendChild(nav)') ||
    !safeInteractions.includes("nav.style.setProperty('z-index', '2000', 'important')")) {
  fail('Android tap-safe router and back-event recovery are missing.');
}

const androidPatcher = await fs.readFile(path.join(ROOT, 'scripts/patch-android.mjs'), 'utf8');
if (!androidPatcher.includes('installImeVisibilityTracker') ||
    !androidPatcher.includes('SOFT_INPUT_ADJUST_RESIZE') ||
    !androidPatcher.includes('addOnGlobalLayoutListener') ||
    !androidPatcher.includes('lastImeVisibleAtMs') ||
    !androidPatcher.includes('dispatchKeyEvent(KeyEvent event)') ||
    !androidPatcher.includes('hideKeyboardBeforeAppBack') ||
    !androidPatcher.includes('getWindowVisibleDisplayFrame') ||
    !androidPatcher.includes('decor.getWindowToken()') ||
    !androidPatcher.includes('hideSoftInputFromWindow(windowToken, 0)')) {
  fail('Native Android Back must track IME visibility before and after Android dismisses the keyboard.');
}

const sharedSync = await fs.readFile(path.join(ROOT, 'APP_SHARED_CLOUD_SYNC_V57.js'), 'utf8');
if (!sharedSync.includes('POLL_INTERVAL=45000') || !sharedSync.includes('pollIntervalMs:POLL_INTERVAL') ||
    !sharedSync.includes('v45IsCloudOwner') || !sharedSync.includes('v21OwnerIsVerified') ||
    !sharedSync.includes('v54SyncAllNow') || !sharedSync.includes('v54RefreshSharedContent') ||
    !sharedSync.includes('v47RefreshCloudSettings') || !sharedSync.includes('loadPublicCloudDataV21') ||
    !sharedSync.includes("reason:queued?'offline-menu-queue':'baseline-initialize'")) {
  fail('Verified-owner sync, safe first baseline initialization and 45-second foreground refresh are incomplete.');
}
const feePreview = await fs.readFile(path.join(ROOT, 'APP_ORDER_FEE_PREVIEW_V57.js'), 'utf8');
if (!feePreview.includes("addEventListener('input',update") || !feePreview.includes('r7-order-delivery-fee-preview-value')) {
  fail('Delivery fee preview is not wired to immediate input events.');
}

const orderPolish = await fs.readFile(path.join(ROOT, 'APP_ORDER_POLISH_54.js'), 'utf8');
if (!orderPolish.includes('v55FreeMarkupKey') ||
    !orderPolish.includes("#v41-item-station-options, #v41-free-addon-status") ||
    orderPolish.includes("if (box.innerHTML !== nextMarkup) box.innerHTML = nextMarkup;")) {
  fail('Item customization observer is not protected against its own option-list mutations.');
}

if (!sourceHtml.includes("const ASEEL_RELEASE_VERSION = '55.16.0';")) {
  fail('Android source version marker is not 55.16.0.');
}
if (!html.includes('name="aseel-android-js-target" content="chrome69"') || !html.includes('id="aseel-chrome69-polyfills"')) {
  fail('Android web bundle is missing Chrome 69 transpilation or the required API polyfills.');
}
if (!html.includes('APP_STARTUP_GATE_V55_11.js?v=55.16.0') ||
    !html.includes('APP_ANDROID_LAYOUT_RUNTIME.js?v=55.16.0') ||
    !html.includes('APP_ANDROID_SAFE_INTERACTIONS.js?v=55.16.0') ||
    !html.includes('APP_ANDROID_STARTUP_STABILITY_V1.js?v=55.16.0') ||
    !html.includes('APP_SHARED_CLOUD_SYNC_V57.js?v=55.16.0') ||
    !html.includes('APP_ORDER_FEE_PREVIEW_V57.js?v=55.16.0') ||
    !html.includes('APP_SWIPE_NAVIGATION_V1.js?v=55.17-swipe')) {
  fail('Android startup and layout runtime cache keys are stale.');
}

const scriptRefs = [...html.matchAll(/<script\b([^>]*)\bsrc=["']([^"']+)["']/gi)]
  .map((match) => match[2].split('?')[0].split('#')[0]);
const missingScripts = [];
for (const src of scriptRefs) {
  if (/^https?:/i.test(src)) continue;
  if (!await exists(path.join(WEB, src))) missingScripts.push(src);
}
if (missingScripts.length) fail('Missing local script files: ' + missingScripts.join(', '));

const sourceJsFiles = [];
for (const entry of await fs.readdir(WEB, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.js')) sourceJsFiles.push(path.join(WEB, entry.name));
}
const sourceForAssets = html + '\\n' + (await Promise.all(sourceJsFiles.map(file => fs.readFile(file, 'utf8')))).join('\\n');
const assetPattern = new RegExp('assets/[A-Za-z0-9_./-]+[.](?:png|jpe?g|webp|svg)', 'gi');
const referencedAssets = new Set(
  [...sourceForAssets.matchAll(assetPattern)]
    .map(match => match[0].split('?')[0].split('#')[0])
);
const missingAssets = [];
for (const asset of referencedAssets) {
  if (!await exists(path.join(WEB, asset))) missingAssets.push(asset);
}
if (missingAssets.length) fail('Missing local image assets: ' + missingAssets.join(', '));

const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter((match) => !/\bsrc=["']/i.test(match[1]) && !/type=["']module["']/i.test(match[1]))
  .map((match) => match[2])
  .filter((source) => source.trim());
for (let i = 0; i < inlineScripts.length; i++) {
  try { new vm.Script(inlineScripts[i], { filename: 'index-inline-' + i + '.js' }); }
  catch (error) { fail('Inline JavaScript syntax error at block ' + i + ': ' + error.message); }
}

const jsFiles = [];
for (const entry of await fs.readdir(WEB, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.js')) jsFiles.push(path.join(WEB, entry.name));
}
const syntaxErrors = [];
for (const file of jsFiles) {
  try { new vm.Script(await fs.readFile(file, 'utf8'), { filename: path.basename(file) }); }
  catch (error) { syntaxErrors.push(path.basename(file) + ': ' + error.message); }
}
if (syntaxErrors.length) fail('External JavaScript syntax errors: ' + syntaxErrors.join(' | '));

const imageFiles = [];
const walk = async (dir) => {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (/\.(png|jpe?g|webp|svg)$/i.test(entry.name)) imageFiles.push(file);
  }
};
await walk(WEB);
const imageDigests = new Map();
const duplicatedImageBytes = [];
for (const file of imageFiles) {
  const bytes = await fs.readFile(file);
  const hash = crypto.createHash('sha256').update(bytes).digest('hex');
  if (imageDigests.has(hash)) duplicatedImageBytes.push([imageDigests.get(hash), path.relative(WEB, file), bytes.length]);
  else imageDigests.set(hash, path.relative(WEB, file));
}
if (duplicatedImageBytes.length) fail('Identical images still duplicated in Android bundle: ' + JSON.stringify(duplicatedImageBytes.slice(0, 12)));

console.log(JSON.stringify({
  ok: true,
  version: '55.16.0',
  localSupabaseSdk: true,
  localFontAwesome: true,
  externalScriptReferences: scriptRefs.filter(src => /^https?:/i.test(src)).length,
  localScriptReferences: scriptRefs.length,
  inlineScriptsSyntaxOk: inlineScripts.length,
  externalJsFilesSyntaxOk: jsFiles.length,
  imageFiles: imageFiles.length,
  identicalImageDuplicates: duplicatedImageBytes.length
}, null, 2));

// Release candidate checks for branding, customer controls, and shared settings.
const releaseFs = await import('node:fs/promises');
const releasePath = await import('node:path');
const releaseWebDir = releasePath.resolve('www');
const releaseManifest = JSON.parse(await releaseFs.readFile(releasePath.join(releaseWebDir, 'manifest.webmanifest'), 'utf8'));
if (releaseManifest.name !== 'المتميز الأصيل للفلافل' || releaseManifest.short_name !== 'المتميز الأصيل للفلافل') {
  throw new Error('Manifest must expose the complete Arabic app name.');
}
const normalizedIconSource = value => String(value || '').replace('./', '');
if (!releaseManifest.icons?.some(icon => normalizedIconSource(icon.src) === 'icon-512.png' && String(icon.purpose || 'any').split(' ').includes('any'))) {
  throw new Error('PWA manifest must use the complete brand icon without forced maskable crop.');
}
await releaseFs.access(releasePath.join(releaseWebDir, '5e8a75377e913c03.png'));
const releaseHtml = await releaseFs.readFile(releasePath.join(releaseWebDir, 'index.html'), 'utf8');
// Validate behavior against source; the staged web files are transpiled to Chrome 69 below.
const swipeRuntime = await releaseFs.readFile(releasePath.resolve('APP_SWIPE_NAVIGATION_V1.js'), 'utf8');
const swipeCommitDistance = swipeRuntime.match(/COMMIT_DISTANCE\s*=\s*(\d+)/);
if (!swipeCommitDistance || Number(swipeCommitDistance[1]) !== 68) {
  throw new Error('Bottom-only swipe navigation must use a 68px commit threshold.');
}
for (const marker of ['nav.addEventListener("touchstart"','nav.addEventListener("touchmove"','nav.addEventListener("touchend"']) {
  if (!swipeRuntime.includes(marker)) throw new Error('Bottom-only swipe navigation is missing safe gesture handling: ' + marker);
}
const canStartIndex=swipeRuntime.indexOf('function canStart(target)');
const navigateIndex=swipeRuntime.indexOf('function navigate(direction)',canStartIndex);
const canStartSource=canStartIndex>=0&&navigateIndex>canStartIndex?swipeRuntime.slice(canStartIndex,navigateIndex):'';
if (!canStartSource.includes('.bottom-nav') || !canStartSource.includes('closest(target')) {
  throw new Error('Swipe start region is not constrained to the bottom navigation bar.');
}
const bottomNavTabs=['home','menu','cart','orders','auth'];
const bottomNavPositions=bottomNavTabs.map(tab=>swipeRuntime.indexOf('"'+tab+'"'));
if (bottomNavPositions.some(position=>position<0) || bottomNavPositions.some((position,index)=>index>0&&position<=bottomNavPositions[index-1])) {
  throw new Error('Bottom navigation order is incomplete or not home → menu → cart → orders → account: '+JSON.stringify(bottomNavPositions));
}
if (swipeRuntime.includes('doc.addEventListener("touchstart"') || swipeRuntime.includes('doc.addEventListener("touchmove"')) {
  throw new Error('Swipe listener still captures touches outside the bottom navigation bar.');
}
const startupRuntime = await releaseFs.readFile(releasePath.resolve('APP_ANDROID_STARTUP_STABILITY_V1.js'), 'utf8');
for (const marker of ['offline-at-startup-release','connection-lost-before-','root.addEventListener("online"']) {
  if (!startupRuntime.includes(marker)) throw new Error('Native startup cloud work is not safely deferred offline: ' + marker);
}
const realtimeRuntime = await releaseFs.readFile(releasePath.resolve('APP_MENU_IMAGE_LIVE_SYNC_V1.js'), 'utf8');
for (const marker of ['waiting-startup-idle','waiting-online','removeChannel','if(!root.navigator?.onLine)']) {
  if (!realtimeRuntime.includes(marker)) throw new Error('Realtime channel does not remain idle while offline/startup is protected: ' + marker);
}
for (const marker of ['5e8a75377e913c03.png','menu-search-submit','r7-order-delivery-fee-preview','aseel-shared-cloud-refresh-v57','APP_SHARED_CLOUD_SYNC_V57.js','APP_ORDER_FEE_PREVIEW_V57.js','APP_SWIPE_NAVIGATION_V1.js']) {
  if (!releaseHtml.includes(marker)) throw new Error('Android web bundle is missing release feature: ' + marker);
}
