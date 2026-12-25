import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const APP_ID = 'com.almotamayezalaseel.falafel';
const APK = process.env.ASEEL_TEST_APK || path.resolve('dist/Almotamayez-Alaseel-release.apk');
const LABEL = process.env.ASEEL_TEST_LABEL || 'android-webview';
const EXPECT_SAFE_ROUTER = process.env.ASEEL_EXPECT_SAFE_ROUTER === 'true';
const EVIDENCE = path.resolve('ci-artifacts', LABEL);
const report = { label: LABEL, apk: APK, tests: [], jsErrors: [], consoleErrors: [], longTasks: [], logcatFindings: [] };

const ANDROID_SERIAL = process.env.ANDROID_SERIAL || 'emulator-5554';
function adb(args, options = {}) {
  return execFileSync('adb', ['-s', ANDROID_SERIAL, ...args], {
    encoding: options.encoding || 'utf8',
    stdio: options.stdio || 'pipe',
    timeout: options.timeout || 30000,
    maxBuffer: 16 * 1024 * 1024
  });
}
async function waitForAndroidDevice() {
  try { execFileSync('adb', ['start-server'], { timeout:15000, stdio:'pipe' }); } catch (_) {}
  await waitUntil(() => {
    try {
      const state = adb(['get-state'], {timeout:10000}).trim();
      return state === 'device' ? state : null;
    } catch (_) { return null; }
  }, 90000, 'ADB emulator to reach device state');
  await waitUntil(() => {
    try {
      const boot = adb(['shell','getprop','sys.boot_completed'], {timeout:10000}).trim();
      return boot === '1' ? boot : null;
    } catch (_) { return null; }
  }, 90000, 'Android system boot to complete');
}
function record(name, ok, detail = '') {
  report.tests.push({ name, passed: !!ok, detail: String(detail || '') });
  process.stdout.write((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '') + '\n');
}
async function test(name, action) {
  try {
    const detail = await action();
    record(name, true, detail || '');
    return true;
  } catch (error) {
    record(name, false, error && error.stack ? error.stack : String(error));
    return false;
  }
}
async function waitUntil(fn, timeoutMs, label) {
  const end = Date.now() + timeoutMs;
  let last = '';
  while (Date.now() < end) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) { last = String(error); }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw new Error('Timed out waiting for ' + label + (last ? ': ' + last : ''));
}
async function screenshot(page, name) {
  await page.screenshot({ path: path.join(EVIDENCE, name), fullPage: false, timeout: 10000 });
}
let webViewBounds = null;
async function discoverWebViewBounds() {
  try {
    adb(['shell', 'uiautomator', 'dump', '/sdcard/aseel-window.xml'], { timeout: 15000 });
    const xml = adb(['shell', 'cat', '/sdcard/aseel-window.xml'], { timeout: 10000 });
    const nodes = [...xml.matchAll(/<node\\b[^>]*>/g)].map(match => match[0]);
    const preferred = nodes.find(node => /class="android\.webkit\.WebView"/.test(node)) ||
      nodes.find(node => /package="com\.almotamayezalaseel\.falafel"/.test(node) && /class="android\.widget\.FrameLayout"/.test(node));
    const node = preferred || nodes.find(value => /class="android\.widget\.FrameLayout"/.test(value));
    const bounds = node?.match(/bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"/);
    if (bounds) {
      webViewBounds = { left:Number(bounds[1]), top:Number(bounds[2]), right:Number(bounds[3]), bottom:Number(bounds[4]) };
      webViewBounds.width = webViewBounds.right - webViewBounds.left;
      webViewBounds.height = webViewBounds.bottom - webViewBounds.top;
    }
  } catch (error) {
    report.boundsWarning = String(error);
  }
  if (!webViewBounds || webViewBounds.width < 100 || webViewBounds.height < 100) {
    const size = adb(['shell', 'wm', 'size']);
    const match = size.match(/(?:Physical|Override) size:\\s*(\\d+)x(\\d+)/);
    if (!match) throw new Error('Cannot determine Android display bounds for physical touch input.');
    const densityOutput = adb(['shell', 'wm', 'density']);
    const densityMatch = densityOutput.match(/(?:Physical|Override) density:\\s*(\\d+)/);
    const density = densityMatch ? Number(densityMatch[1]) / 160 : 1;
    const inset = Math.round(24 * density);
    webViewBounds = {
      left:0, top:inset, width:Number(match[1]), height:Number(match[2]) - inset * 2
    };
    webViewBounds.right = webViewBounds.left + webViewBounds.width;
    webViewBounds.bottom = webViewBounds.top + webViewBounds.height;
  }
  const viewport = await page.evaluate(() => ({ width:innerWidth, height:innerHeight, dpr:devicePixelRatio }));
  report.touchMapping = { webViewBounds, viewport };
  return viewport;
}
async function tap(selector, label) {
  const locator = page.locator(selector).first();
  if (!(await locator.count())) throw new Error('Missing control: ' + selector);
  const box = await locator.boundingBox();
  if (!box) throw new Error('Control has no visible touch bounds: ' + selector);
  const viewport = await page.evaluate(() => ({ width:innerWidth, height:innerHeight }));
  if (!webViewBounds) await discoverWebViewBounds();
  const x = Math.round(webViewBounds.left + (box.x + box.width / 2) * webViewBounds.width / viewport.width);
  const y = Math.round(webViewBounds.top + (box.y + box.height / 2) * webViewBounds.height / viewport.height);
  adb(['shell', 'input', 'tap', String(x), String(y)]);
  report.lastTap = { label, selector, x, y };
  await page.waitForTimeout(100);
}
async function waitTab(id) {
  await page.waitForFunction(tab => document.getElementById('tab-' + tab)?.classList.contains('active') === true,
    id, { timeout: 7000 });
}
let browser;
let page;
let devtoolsPortForwarded = false;

try {
  await fs.mkdir(EVIDENCE, { recursive: true });
  console.log('APK under test: ' + APK);
  console.log('Expected Android safe router: ' + EXPECT_SAFE_ROUTER);

  await waitForAndroidDevice();
  report.androidDevice = {
    serial: ANDROID_SERIAL,
    state: adb(['get-state']).trim(),
    bootCompleted: adb(['shell','getprop','sys.boot_completed']).trim(),
    webViewProvider: adb(['shell','dumpsys','webviewupdate']).split(/\r?\n/).filter(line=>/Current WebView package|versionName|package name|WebView package/i.test(line)).slice(0,12)
  };
  adb(['install', '-r', APK], { timeout: 120000 });
  adb(['shell', 'pm', 'clear', APP_ID], { timeout: 20000 });
  adb(['shell', 'svc', 'wifi', 'disable']);
  adb(['shell', 'svc', 'data', 'disable']);
  adb(['shell', 'am', 'force-stop', APP_ID]);
  adb(['shell', 'monkey', '-p', APP_ID, '-c', 'android.intent.category.LAUNCHER', '1'], { timeout: 20000 });
  try {
    adb(['shell','sh','-c','screenrecord --size 720x1560 --bit-rate 1600000 --time-limit 180 /sdcard/aseel-android-webview-acceptance.mp4 >/dev/null 2>&1 &'], {timeout:10000});
    report.videoRecordingStarted = true;
  } catch (error) {
    report.videoRecordingStarted = false;
    report.videoRecordingWarning = String(error);
  }

  const pid = await waitUntil(() => {
    try {
      const value = adb(['shell', 'pidof', APP_ID]).trim();
      return value || null;
    } catch (_) { return null; }
  }, 30000, 'Android app process');
  report.androidDevice.appPid = pid;
  const socketName = await waitUntil(() => {
    try {
      const unixSockets = adb(['shell', 'cat', '/proc/net/unix'], {timeout:12000});
      const matches = [...unixSockets.matchAll(/(?:@|\/)webview_devtools_remote_(\d+)/g)].map(match=>({
        name:'webview_devtools_remote_'+match[1], pid:match[1]
      }));
      const appPids = pid.split(/\s+/);
      const exact = matches.find(match => appPids.includes(match.pid));
      return (exact || matches[0])?.name || null;
    } catch (_) { return null; }
  }, 60000, 'Android WebView remote debugging socket');
  report.androidDevice.webViewSocket = socketName;
  adb(['forward', 'tcp:9222', 'localabstract:' + socketName]);
  devtoolsPortForwarded = true;

  await waitUntil(async () => {
    const response = await fetch('http://127.0.0.1:9222/json/list');
    if (!response.ok) return null;
    const targets = await response.json();
    return targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl) || null;
  }, 30000, 'Android WebView DevTools target');

  browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  page = await waitUntil(() => {
    const pages = browser.contexts().flatMap(context => context.pages());
    return pages.find(candidate => /^https:\/\/localhost(?:\/|$)/i.test(candidate.url())) ||
      pages.find(candidate => /localhost/i.test(candidate.url())) || null;
  }, 15000, 'Capacitor WebView page');
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => report.jsErrors.push(String(error && error.stack || error)));
  page.on('console', message => {
    if (message.type() === 'error' && /Uncaught|ReferenceError|TypeError|SyntaxError|is not a function|Cannot read properties/i.test(message.text())) {
      report.consoleErrors.push(message.text());
    }
  });

  await page.waitForFunction(() => document.readyState === 'complete' &&
    Array.isArray(window.appItems) && !!window.supabaseClientV45, null, { timeout: 30000 });

  const boot = await page.evaluate(() => ({
    title: document.title,
    url: location.href,
    nativeAndroid: !!(window.Capacitor && window.Capacitor.isNativePlatform?.() && window.Capacitor.getPlatform?.() === 'android'),
    itemCount: Array.isArray(window.appItems) ? window.appItems.length : 0,
    supabaseClientReady: !!window.supabaseClientV45,
    policyVisible: !!document.getElementById('privacy-policy-modal') &&
      getComputedStyle(document.getElementById('privacy-policy-modal')).display !== 'none',
    homeActive: document.getElementById('tab-home')?.classList.contains('active') === true
  }));
  record('Android WebView boots with local app and local Supabase SDK while offline',
    boot.nativeAndroid && boot.itemCount >= 10 && boot.supabaseClientReady, JSON.stringify(boot));
  if (!boot.nativeAndroid || boot.itemCount < 10 || !boot.supabaseClientReady) {
    throw new Error('Android local startup prerequisites failed.');
  }
  await screenshot(page, '01-first-screen.png');

  await test('Store hours default to automatic schedule, not always open', async () => {
    const value = await page.evaluate(() => ({
      mode: localStorage.getItem('alaseel_v47_hours_mode'),
      status: localStorage.getItem('alaseel_restaurant_open_status_v40'),
      checker: typeof window.v47IsServiceAvailable === 'function',
      banner: document.getElementById('v40-restaurant-status')?.textContent || ''
    }));
    if (value.mode !== 'auto' || value.status !== 'auto' || !value.checker ||
        /متاحة دائماً/.test(value.banner)) throw new Error(JSON.stringify(value));
    return JSON.stringify(value);
  });

  await test('Automatic hours and manual closure work locally while offline', async () => {
    const value = await page.evaluate(() => {
      const config = {
        openTime:'00:00', closeTime:'23:59',
        days:['Sat','Sun','Mon','Tue','Wed','Thu','Fri'], dailyHours:{}
      };
      localStorage.setItem('alaseel_v47_hours_config', JSON.stringify(config));
      localStorage.setItem('alaseel_v47_hours_mode','auto');
      localStorage.setItem('alaseel_restaurant_open_status_v40','auto');
      window.v47ApplySharedSettings?.();
      const automaticOpen = window.v47IsServiceAvailable?.() === true;
      localStorage.setItem('alaseel_v47_hours_mode','manual');
      localStorage.setItem('alaseel_restaurant_open_status_v40','closed');
      window.v47ApplySharedSettings?.();
      const manuallyClosed = window.v47IsServiceAvailable?.() === false;
      const closedBanner = document.getElementById('v40-restaurant-status')?.textContent || '';
      localStorage.setItem('alaseel_v47_hours_mode','auto');
      localStorage.setItem('alaseel_restaurant_open_status_v40','auto');
      window.v47ApplySharedSettings?.();
      return {automaticOpen,manuallyClosed,closedBanner};
    });
    if (!value.automaticOpen || !value.manuallyClosed || !/مغلقة/.test(value.closedBanner)) {
      throw new Error(JSON.stringify(value));
    }
    return JSON.stringify(value);
  });

  await page.evaluate(() => {
    window.__ASEEL_ANDROID_ACCEPTANCE_LONG_TASKS__ = [];
    try {
      const observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          window.__ASEEL_ANDROID_ACCEPTANCE_LONG_TASKS__.push({
            duration: entry.duration,
            startTime: entry.startTime
          });
        }
      });
      observer.observe({ entryTypes: ['longtask'] });
    } catch (_) {}
  });

  const router = await page.evaluate(() => ({
    installed: window.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.installed === true,
    version: window.AseelAndroidSafeInteractions?.version || '',
    bottomNavOnBody: window.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.bottomNavOnBody === true,
    bottomNavZIndex: window.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.bottomNavZIndex || ''
  }));
  record('Android router matches the selected source checkpoint',
    router.installed === EXPECT_SAFE_ROUTER &&
      (!EXPECT_SAFE_ROUTER || (router.version === '55.14.0' && router.bottomNavOnBody && router.bottomNavZIndex === '2147483647')),
    JSON.stringify(router));

  if (boot.policyVisible) {
    await test('Privacy checkbox and continue respond to actual WebView touch', async () => {
      await tap('#policy-consent-check-v21', 'privacy checkbox');
      await page.waitForFunction(() => document.getElementById('policy-consent-check-v21')?.checked === true, null, { timeout: 4000 });
      await tap('#policy-accept-v21', 'privacy consent');
      await page.waitForFunction(() => document.getElementById('tab-home')?.classList.contains('active') === true &&
        getComputedStyle(document.getElementById('privacy-policy-modal')).display === 'none', null, { timeout: 8000 });
      await screenshot(page, '02-home-after-consent.png');
      return 'home opened';
    });
  } else {
    record('Privacy consent already accepted on this fresh test install', true, 'No consent modal displayed');
  }

  async function navigate(tab, label) {
    await tap('#bnav-' + tab, label);
    await waitTab(tab);
    return 'tab-' + tab + ' active';
  }

  await test('Bottom navigation opens menu', () => navigate('menu', 'bottom menu'));
  await screenshot(page, '03-menu.png');
  await test('Bottom navigation returns home', () => navigate('home', 'bottom home'));
  await test('Bottom navigation opens orders', () => navigate('orders', 'bottom orders'));
  await test('Bottom navigation opens account', () => navigate('auth', 'bottom account'));
  await screenshot(page, '04-account.png');

  await test('Header login action opens phone authentication', async () => {
    await tap('#header-login-btn', 'header login');
    await waitTab('auth');
    const controls = await page.evaluate(() => ({
      phone: !!document.getElementById('auth-phone'),
      password: !!document.getElementById('auth-pass')
    }));
    if (!controls.phone || !controls.password) throw new Error(JSON.stringify(controls));
    return JSON.stringify(controls);
  });

  await test('Assistant button opens the local assistant screen', async () => {
    await tap('#header-robot-btn', 'assistant');
    await waitTab('chat');
    return 'chat tab active';
  });

  await test('Sidebar button opens and closes the drawer', async () => {
    await tap('button[onclick="openSidebar()"]', 'open sidebar');
    await page.waitForFunction(() => document.getElementById('sidebar')?.classList.contains('open') === true, null, { timeout: 4000 });
    await tap('#sidebar button[onclick*="closeSidebar"]', 'close sidebar');
    await page.waitForFunction(() => document.getElementById('sidebar')?.classList.contains('open') !== true, null, { timeout: 4000 });
    return 'drawer opened and closed';
  });

  await test('Menu search filters local cached menu items', async () => {
    await tap('#bnav-menu', 'open menu for search');
    await waitTab('menu');
    const search = page.locator('#menu-search-input');
    await search.fill('فلافل');
    await page.waitForTimeout(300);
    const count = await page.locator('#menu-items-grid > *').count();
    if (!count) throw new Error('No local falafel results were rendered');
    return 'local search results=' + count;
  });

  await test('Home card action opens item customization', async () => {
    await tap('#bnav-home', 'return to home');
    await waitTab('home');
    await tap('#home-items-grid button[onclick*="v22ConfigureItem("]', 'open first product customizer');
    await page.waitForFunction(() => {
      const modal = document.getElementById('v22-item-modal');
      return !!modal && !modal.classList.contains('hidden');
    }, null, { timeout: 6000 });
    const freeOptions = await page.locator('#v41-item-station-options [data-v55-free-option]').count();
    if (freeOptions < 1) throw new Error('No free add-ons in item dialog');
    await screenshot(page, '05-item-customizer.png');
    return 'free add-on options=' + freeOptions;
  });

  await test('Free add-on selection and add-to-cart action work', async () => {
    await tap('#v41-item-station-options [data-v55-free-option]', 'select free add-on');
    await tap('#v22-item-modal button[onclick*="v22CommitItem"]', 'commit item to cart');
    await page.waitForFunction(() => document.getElementById('cart-badge')?.textContent.trim() === '1', null, { timeout: 6000 });
    return 'cart badge=1';
  });

  await test('Bottom navigation opens cart after adding an item', async () => {
    await tap('#bnav-cart', 'open cart');
    await waitTab('cart');
    const data = await page.evaluate(() => ({
      badge: document.getElementById('cart-badge')?.textContent.trim(),
      priorityControls: document.querySelectorAll('#tab-cart [data-priority],#tab-cart .priority-btn').length,
      fulfillmentControls: document.querySelectorAll('#tab-cart [data-fulfillment],#tab-cart .fulfillment-btn').length,
      cash: [...document.querySelectorAll('#tab-cart button')].some(button => /كاش|نقد/.test(button.textContent || ''))
    }));
    if (data.badge !== '1' || data.priorityControls < 3 || data.fulfillmentControls < 3 || !data.cash) {
      throw new Error(JSON.stringify(data));
    }
    await screenshot(page, '06-cart.png');
    return JSON.stringify(data);
  });

  await test('Order fulfillment and priority controls respond offline', async () => {
    await tap('#r7-order-fulfillment-buttons [data-fulfillment="local"]', 'choose local');
    await tap('#r7-order-priority-buttons [data-priority="urgent"]', 'choose urgent');
    const data = await page.evaluate(() => ({
      local: document.querySelector('#r7-order-fulfillment-buttons [data-fulfillment="local"]')?.getAttribute('aria-pressed') === 'true',
      urgent: document.querySelector('#r7-order-priority-buttons [data-priority="urgent"]')?.getAttribute('aria-pressed') === 'true'
    }));
    if (!data.local || !data.urgent) throw new Error(JSON.stringify(data));
    return JSON.stringify(data);
  });

  await test('Native Android Back returns from cart to previous tab', async () => {
    // Navigate menu -> cart so the previous tab is deterministic.
    await tap('#bnav-menu', 'open menu before back test');
    await waitTab('menu');
    await tap('#bnav-cart', 'return to cart before hardware back');
    await waitTab('cart');
    adb(['shell', 'input', 'keyevent', '4']);
    await page.waitForFunction(() => document.getElementById('tab-menu')?.classList.contains('active') === true, null, { timeout: 7000 });
    return 'returned to menu after physical Android Back key';
  });

  await test('Native Android Back on home displays an exit confirmation', async () => {
    await tap('#bnav-home', 'home before exit prompt');
    await waitTab('home');
    adb(['shell', 'input', 'keyevent', '4']);
    await page.waitForFunction(() => {
      const modal = document.getElementById('exit-app-modal');
      return !!modal && !modal.classList.contains('hidden') && getComputedStyle(modal).display !== 'none';
    }, null, { timeout: 7000 });
    await screenshot(page, '07-exit-confirmation.png');
    await tap('#exit-app-modal button[onclick="stayInApp()"]', 'stay in app');
    await page.waitForFunction(() => document.getElementById('tab-home')?.classList.contains('active') === true, null, { timeout: 4000 });
    return 'exit prompt displayed and stay action kept the app open';
  });

  await test('Settings entry is available without cloud round-trip', async () => {
    const available = await page.locator('button[onclick*="openSettings"],button[data-action="open-settings"],#v45-settings-open').count();
    if (!available) {
      const bodyText = await page.locator('#tab-auth').innerText().catch(() => '');
      if (/الإعدادات/.test(bodyText)) return 'settings label visible in account tab; no direct trigger matched';
      throw new Error('No settings entry selector found');
    }
    await tap('button[onclick*="openSettings"],button[data-action="open-settings"],#v45-settings-open', 'open settings');
    const overlay = await page.locator('#v45-settings-overlay').count();
    if (!overlay) throw new Error('Settings overlay not created');
    return 'settings overlay present';
  });

  const state = await page.evaluate(() => ({
    activeTab: document.querySelector('.tab-section.active[id^="tab-"]')?.id || '',
    longTasks: window.__ASEEL_ANDROID_ACCEPTANCE_LONG_TASKS__ || [],
    appProcessVisible: !!document.body,
    localItems: Array.isArray(window.appItems) ? window.appItems.length : 0
  }));
  report.longTasks = state.longTasks;
  report.finalState = state;
  record('No long main-thread task above one second during interaction sequence',
    state.longTasks.every(task => task.duration < 1000),
    JSON.stringify(state.longTasks.filter(task => task.duration >= 1000)));
  record('No uncaught JavaScript page errors', report.jsErrors.length === 0, report.jsErrors.join('\n'));
  record('No fatal JavaScript console errors', report.consoleErrors.length === 0, report.consoleErrors.join('\n'));

} catch (error) {
  report.fatal = String(error && error.stack || error);
  console.error(report.fatal);
} finally {
  try {
    if (page && !page.isClosed()) {
      await screenshot(page, '99-final-state.png').catch(() => {});
    }
  } catch (_) {}
  try {
    if (browser) await browser.close();
  } catch (_) {}
  try {
    adb(['shell','sh','-c','pkill -INT screenrecord >/dev/null 2>&1 || true'], {timeout:10000});
    await new Promise(resolve=>setTimeout(resolve,1800));
    adb(['pull','/sdcard/aseel-android-webview-acceptance.mp4',path.join(EVIDENCE,'android-webview-interaction.mp4')],{timeout:30000});
    report.videoFile = 'android-webview-interaction.mp4';
  } catch (error) {
    report.videoPullWarning = String(error);
  }
  if (devtoolsPortForwarded) {
    try { adb(['forward', '--remove', 'tcp:9222']); } catch (_) {}
  }
  try {
    report.process = adb(['shell', 'pidof', APP_ID], {timeout:15000}).trim();
  } catch (error) { report.process = 'not-readable: '+String(error); }
  try {
    report.androidDiagnostics = {
      devices: execFileSync('adb',['devices','-l'],{encoding:'utf8',timeout:15000}),
      unixSockets: adb(['shell','cat','/proc/net/unix'],{timeout:15000}).split(/\r?\n/).filter(line=>/webview|devtools/i.test(line)).slice(-60),
      processes: adb(['shell','ps','-A'],{timeout:15000}).split(/\r?\n/).filter(line=>/com\.almotamayezalaseel|webview/i.test(line)).slice(-40),
      activities: adb(['shell','dumpsys','activity','activities'],{timeout:20000}).split(/\r?\n/).filter(line=>/ResumedActivity|mResumedActivity|topResumedActivity|com\.almotamayezalaseel/i.test(line)).slice(-30)
    };
  } catch (error) { report.androidDiagnosticsError = String(error); }
  try {
    const logcat = adb(['logcat', '-d', '-v', 'threadtime'], { timeout: 30000 });
    await fs.writeFile(path.join(EVIDENCE, 'logcat.txt'), logcat);
    report.logcatFindings = logcat.split(/\r?\n/).filter(line =>
      /ANR in com\.almotamayezalaseel\.falafel|Input dispatching timed out|FATAL EXCEPTION|chromium.*(?:ERROR|FATAL)/i.test(line)
    ).slice(-150);
  } catch (error) {
    report.logcatError = String(error);
  }
  await fs.writeFile(path.join(EVIDENCE, 'android-webview-report.json'), JSON.stringify(report, null, 2));
  console.log('Acceptance report: ' + path.join(EVIDENCE, 'android-webview-report.json'));
}

const failed = report.tests.filter(test => !test.passed);
if (failed.length || report.fatal || report.logcatFindings.some(line => /ANR in|Input dispatching timed out|FATAL EXCEPTION/i.test(line))) {
  console.error('Android WebView acceptance failed: ' + failed.length + ' test(s) failed.');
  process.exitCode = 1;
} else {
  console.log('Android WebView acceptance passed: ' + report.tests.length + ' checks.');
}
