import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { transformSync } from 'esbuild';

const APP_ID = 'com.almotamayezalaseel.falafel';
const APK = process.env.ASEEL_TEST_APK || path.resolve('dist/Almotamayez-Alaseel-release.apk');
const LABEL = process.env.ASEEL_TEST_LABEL || 'android-webview';
const EXPECT_SAFE_ROUTER = process.env.ASEEL_EXPECT_SAFE_ROUTER === 'true';
const EXPECT_AUTO_HOURS = process.env.ASEEL_EXPECT_AUTO_HOURS === 'true';
const EVIDENCE = path.resolve('ci-artifacts', LABEL);
const report = { label: LABEL, apk: APK, tests: [], jsErrors: [], consoleErrors: [], longTasks: [], logcatFindings: [] };

const ANDROID_SERIAL = process.env.ANDROID_SERIAL || 'emulator-5554';
function adb(args, options = {}) {
  return execFileSync('adb', ['-s', ANDROID_SERIAL, ...args], {
    encoding: Object.prototype.hasOwnProperty.call(options,'encoding') ? options.encoding : 'utf8',
    stdio: options.stdio || 'pipe',
    timeout: options.timeout || 30000,
    maxBuffer: options.maxBuffer || 16 * 1024 * 1024
  });
}

function parseNativeGfxInfo(output) {
  const raw = String(output || '');
  const pick = (pattern) => {
    const match = raw.match(pattern);
    return match ? Number(match[1].replace(/,/g,'')) : null;
  };
  const percentileFromSummary = (p) => {
    const match = raw.match(new RegExp('^' + p + 'th percentile:\\s*([\\d.]+)ms$', 'im'));
    return match ? Number(match[1]) : null;
  };
  const totalFrames = pick(/Total frames rendered:\s*([\d,]+)/i);
  const jankyFrames = pick(/Janky frames:\s*([\d,]+)/i);
  const jankyPercentMatch = raw.match(/Janky frames:\s*[\d,]+\s*\(([\d.]+)%\)/i);
  const histogramLine = raw.match(/^HISTOGRAM:\s*(.+)$/im);
  const histogramBuckets = [];
  if (histogramLine) {
    const bucketPattern = /(\d+(?:\.\d+)?)ms=(\d+)/g;
    let bucketMatch;
    while ((bucketMatch = bucketPattern.exec(histogramLine[1])) !== null) {
      histogramBuckets.push({ upperMs:Number(bucketMatch[1]), count:Number(bucketMatch[2]) });
    }
  }
  const histogramFrameCount = histogramBuckets.reduce((sum,bucket)=>sum+bucket.count,0);
  const histogramMax = histogramBuckets.reduce((max,bucket)=>bucket.count>0?Math.max(max,bucket.upperMs):max,0);
  const histogramOver1500 = histogramBuckets.reduce((sum,bucket)=>sum+(bucket.upperMs>1500?bucket.count:0),0);

  const profileSection = raw.split('---PROFILEDATA---')[1]?.split('---PROFILEDATA---')[0] || '';
  const profileLines = profileSection.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  let columns = null;
  const frameDurations = [];
  const uiWorkDurations = [];
  const renderSyncWaitDurations = [];
  const swapBuffersDurations = [];
  const gpuWorkDurations = [];
  let invalidFrameRows = 0;
  const metric = (cells,startName,endName) => {
    if (!columns || columns[startName]===undefined || columns[endName]===undefined) return null;
    const start=Number(cells[columns[startName]]),end=Number(cells[columns[endName]]);
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<=0||end<start) return null;
    const duration=end-start;
    return duration>0&&duration<=30000000000?duration/1e6:null;
  };
  for (const line of profileLines) {
    if (/^Flags,/.test(line)) {
      columns=Object.fromEntries(line.split(',').map((name,index)=>[name.trim(),index]));
      continue;
    }
    if (!columns || !/^\d+,/.test(line)) continue;
    const cells=line.split(',');
    const frameMs=metric(cells,'IntendedVsync','FrameCompleted');
    if(frameMs===null) {
      const intended=Number(cells[columns.IntendedVsync]),completed=Number(cells[columns.FrameCompleted]);
      if(Number.isFinite(intended)&&intended>0&&Number.isFinite(completed)&&completed>0) invalidFrameRows++;
      continue;
    }
    frameDurations.push(frameMs);
    const traversal=metric(cells,'PerformTraversalsStart','DrawStart');
    const syncWait=metric(cells,'SyncQueued','SyncStart');
    const swap=metric(cells,'IssueDrawCommandsStart','SwapBuffers');
    const gpu=metric(cells,'IssueDrawCommandsStart','GpuCompleted');
    if(traversal!==null)uiWorkDurations.push(traversal);
    if(syncWait!==null)renderSyncWaitDurations.push(syncWait);
    if(swap!==null)swapBuffersDurations.push(swap);
    if(gpu!==null)gpuWorkDurations.push(gpu);
  }
  const sorted = values => values.slice().sort((a,b)=>a-b);
  const percentile = (values,p) => {
    const valuesSorted=sorted(values);
    return valuesSorted.length
      ? Math.round(valuesSorted[Math.min(valuesSorted.length-1,Math.ceil(valuesSorted.length*p)-1)]*10)/10
      : null;
  };
  const p50Summary=percentileFromSummary(50);
  const p90Summary=percentileFromSummary(90);
  const p95Summary=percentileFromSummary(95);
  const p99Summary=percentileFromSummary(99);
  const maxCsv=frameDurations.length?Math.max(...frameDurations):null;
  const maxFrameMs=histogramBuckets.length?histogramMax:maxCsv;
  return {
    totalFrames, jankyFrames,
    jankyPercent: jankyPercentMatch ? Number(jankyPercentMatch[1]) : null,
    slowUiThread: pick(/Number Slow UI thread:\s*(\d+)/i),
    slowBitmapUploads: pick(/Number Slow bitmap uploads:\s*(\d+)/i),
    slowDrawCommands: pick(/Number Slow issue draw commands:\s*(\d+)/i),
    frameStatsSource:histogramBuckets.length?(frameDurations.length?'profiledata+histogram':'legacy-histogram'):(frameDurations.length?'profiledata':'unparsed'),
    histogramFrameCount,
    parsedFrameCount: frameDurations.length,
    invalidFrameRows,
    p50FrameMs:p50Summary??percentile(frameDurations,.5),
    p90FrameMs:p90Summary??percentile(frameDurations,.9),
    p95FrameMs:p95Summary??percentile(frameDurations,.95),
    maxFrameMs:maxFrameMs===null?null:Math.round(maxFrameMs*10)/10,
    p99FrameMs:p99Summary??percentile(frameDurations,.99),
    framesOver1500Ms:histogramBuckets.length?histogramOver1500:frameDurations.filter(x=>x>1500).length,
    p95UiTraversalMs: percentile(uiWorkDurations,.95),
    p95RenderSyncWaitMs: percentile(renderSyncWaitDurations,.95),
    p95SwapBuffersMs: percentile(swapBuffersDurations,.95),
    p95GpuWorkMs: percentile(gpuWorkDurations,.95)
  };
}
function resetNativeFrameObservation() {
  const result = { gfxInfoReset:false, logcatCleared:false, errors:[] };
  try { adb(['shell','dumpsys','gfxinfo',APP_ID,'reset'],{timeout:12000}); result.gfxInfoReset=true; }
  catch(error) { result.errors.push('gfxinfo reset: '+String(error?.message||error)); }
  try { adb(['logcat','-c'],{timeout:12000}); result.logcatCleared=true; }
  catch(error) { result.errors.push('logcat clear: '+String(error?.message||error)); }
  return result;
}
async function captureNativeFrameObservation(label, appPid) {
  const result = { label, appPid:String(appPid||''), gfxInfo:null, choreographerSkippedFrames:[], captureErrors:[] };
  try {
    const raw = adb(['shell','dumpsys','gfxinfo',APP_ID,'framestats'],{timeout:20000,maxBuffer:16*1024*1024});
    await fs.writeFile(path.join(EVIDENCE,label+'-gfxinfo-framestats.txt'),raw);
    result.gfxInfo = parseNativeGfxInfo(raw);
  } catch(error) { result.captureErrors.push('gfxinfo: '+String(error?.message||error)); }
  try {
    const raw = adb(['logcat','-d','-v','threadtime','-s','Choreographer:I'],{timeout:20000,maxBuffer:16*1024*1024});
    await fs.writeFile(path.join(EVIDENCE,label+'-choreographer-logcat.txt'),raw);
    const pid = String(appPid||'').trim();
    const pattern = /^\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d+\s+(\d+)\s+\d+\s+I\s+Choreographer:\s+Skipped\s+(\d+)\s+frames/i;
    for (const line of raw.split(/\r?\n/)) {
      const match = line.match(pattern);
      if (match && match[1]===pid) result.choreographerSkippedFrames.push({line,frames:Number(match[2])});
    }
  } catch(error) { result.captureErrors.push('Choreographer logcat: '+String(error?.message||error)); }
  result.maxChoreographerSkippedFrames = result.choreographerSkippedFrames.reduce((m,x)=>Math.max(m,x.frames),0);
  try {
    const rendererRaw=adb(['logcat','-d','-v','threadtime','-s','OpenGLRenderer:W','eglCodecCommon:E','EGL_emulation:E','AndroidRuntime:E'],{timeout:20000,maxBuffer:16*1024*1024});
    await fs.writeFile(path.join(EVIDENCE,label+'-renderer-logcat.txt'),rendererRaw);
    const pid=String(appPid||'').trim();
    result.rendererLines=rendererRaw.split(/\r?\n/).filter(line=>pid&&line.includes(' '+pid+' '));
    result.daveyWarnings=result.rendererLines.filter(line=>/OpenGLRenderer:.*Davey!/i.test(line));
    result.eglWarnings=result.rendererLines.filter(line=>/eglCodecCommon|EGL_emulation|Failed to initialize|Unknown dataspace/i.test(line));
  } catch(error) { result.captureErrors.push('renderer logcat: '+String(error?.message||error)); }
  result.nativeFreezeDetected = !!(
    (result.gfxInfo?.maxFrameMs!=null && result.gfxInfo.maxFrameMs>1500) ||
    result.maxChoreographerSkippedFrames>=90
  );
  return result;
}

let webViewNetworkOffline = true;
function enableOfflineModeForTest() {
  const attempts = [];
  const attempt = (name, args) => {
    try {
      const output = adb(args, { timeout: 12000 }).trim();
      attempts.push({ name, ok: true, output: output.slice(0, 180) });
      return true;
    } catch (error) {
      const stderr = error?.stderr ? String(error.stderr).trim() : '';
      const stdout = error?.stdout ? String(error.stdout).trim() : '';
      attempts.push({ name, ok: false, code: error?.status ?? null,
        stderr: (stderr || stdout || error?.message || String(error)).slice(0, 400) });
      return false;
    }
  };
  // Android 8's unprivileged shell cannot call WifiManager.setWifiEnabled.
  // Elevate the emulator adb daemon first when the image permits it; otherwise
  // do not invoke the crashing legacy svc command as shell.
  let adbRoot = false;
  try {
    const rootOutput = execFileSync('adb', ['-s', ANDROID_SERIAL, 'root'], { encoding:'utf8', timeout:12000, stdio:'pipe' }).trim();
    execFileSync('adb', ['-s', ANDROID_SERIAL, 'wait-for-device'], { encoding:'utf8', timeout:15000, stdio:'pipe' });
    adbRoot = true;
    attempts.push({name:'adb-root',ok:true,output:rootOutput.slice(0,180)});
  } catch (error) {
    const detail = error?.stderr ? String(error.stderr).trim() : (error?.message || String(error));
    attempts.push({name:'adb-root',ok:false,stderr:detail.slice(0,240)});
  }
  if (adbRoot) attempt('svc-wifi-disable', ['shell', 'svc', 'wifi', 'disable']);
  else attempts.push({name:'svc-wifi-disable',ok:false,stderr:'Skipped: emulator adb root was unavailable; avoid the Android 8 CHANGE_WIFI_STATE shell crash.'});
  attempt('svc-data-disable', ['shell', 'svc', 'data', 'disable']);
  attempt('airplane-mode-setting', ['shell', 'settings', 'put', 'global', 'airplane_mode_on', '1']);
  attempt('airplane-mode-broadcast', ['shell', 'am', 'broadcast', '-a', 'android.intent.action.AIRPLANE_MODE', '--ez', 'state', 'true']);
  attempt('wifi-setting-off', ['shell', 'settings', 'put', 'global', 'wifi_on', '0']);
  attempt('cmd-wifi-disable', ['shell', 'cmd', 'wifi', 'set-wifi-enabled', 'disabled']);
  let airplane = '', wifi = '';
  try { airplane = adb(['shell', 'settings', 'get', 'global', 'airplane_mode_on']).trim(); } catch (_) {}
  try { wifi = adb(['shell', 'settings', 'get', 'global', 'wifi_on']).trim(); } catch (_) {}
  report.androidDevice.networkIsolation = { airplaneMode: airplane, wifiSetting: wifi, attempts };
  if (airplane !== '1') {
    throw new Error('Could not confirm Android emulator airplane mode. Offline acceptance was not started: ' + JSON.stringify(report.androidDevice.networkIsolation));
  }
  webViewNetworkOffline = true;
  return report.androidDevice.networkIsolation;
}
async function enableOnlineModeForTest() {
  const attempts = [];
  const attempt = (name, args) => {
    try {
      const output = adb(args, { timeout: 12000 }).trim();
      attempts.push({ name, ok: true, output: output.slice(0, 180) });
      return true;
    } catch (error) {
      const detail = error?.stderr ? String(error.stderr).trim() : (error?.message || String(error));
      attempts.push({ name, ok: false, detail: detail.slice(0, 300) });
      return false;
    }
  };
  let adbRoot = false;
  try {
    const rootOutput = execFileSync('adb', ['-s', ANDROID_SERIAL, 'root'], { encoding:'utf8', timeout:12000, stdio:'pipe' }).trim();
    execFileSync('adb', ['-s', ANDROID_SERIAL, 'wait-for-device'], { encoding:'utf8', timeout:15000, stdio:'pipe' });
    adbRoot = true;
    attempts.push({ name:'adb-root', ok:true, output:rootOutput.slice(0,180) });
  } catch (error) {
    const detail = error?.stderr ? String(error.stderr).trim() : (error?.message || String(error));
    attempts.push({ name:'adb-root', ok:false, detail:detail.slice(0,240) });
  }
  attempt('airplane-mode-setting-off', ['shell', 'settings', 'put', 'global', 'airplane_mode_on', '0']);
  attempt('airplane-mode-broadcast-off', ['shell', 'am', 'broadcast', '-a', 'android.intent.action.AIRPLANE_MODE', '--ez', 'state', 'false']);
  attempt('wifi-setting-on', ['shell', 'settings', 'put', 'global', 'wifi_on', '1']);
  attempt('cmd-wifi-enable', ['shell', 'cmd', 'wifi', 'set-wifi-enabled', 'enabled']);
  if (adbRoot) attempt('svc-wifi-enable', ['shell', 'svc', 'wifi', 'enable']);
  attempt('svc-data-enable', ['shell', 'svc', 'data', 'enable']);
  let airplane = '', wifi = '';
  try { airplane = adb(['shell', 'settings', 'get', 'global', 'airplane_mode_on']).trim(); } catch (_) {}
  try { wifi = adb(['shell', 'settings', 'get', 'global', 'wifi_on']).trim(); } catch (_) {}
  report.androidDevice.onlineNetwork = { airplaneMode: airplane, wifiSetting: wifi, attempts };
  try {
    await page.connection.send('Network.emulateNetworkConditions', {
      offline:false, latency:0, downloadThroughput:-1, uploadThroughput:-1, connectionType:'wifi'
    });
    webViewNetworkOffline = false;
    report.androidDevice.webViewNetworkEmulation = { method:'CDP Network.emulateNetworkConditions', offline:false };
  } catch (error) { report.androidDevice.webViewNetworkOnlineResetError = String(error); }
  try {
    const connectivity = adb(['shell','dumpsys','connectivity'],{timeout:15000});
    report.androidDevice.onlineConnectivity = connectivity.split(/\r?\n/)
      .filter(line => /Active default network|VALIDATED|INTERNET|WIFI|CONNECTED|NetworkAgentInfo/i.test(line)).slice(0,100);
  } catch (error) { report.androidDevice.onlineConnectivityError = String(error); }
  await new Promise(resolve => setTimeout(resolve, 1200));
  return report.androidDevice.onlineNetwork;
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

class AndroidCdpConnection {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
    socket.addEventListener('message', event => {
      Promise.resolve().then(async () => {
        let raw = event.data;
        if (raw && typeof raw !== 'string' && typeof raw.text === 'function') raw = await raw.text();
        if (typeof raw !== 'string') raw = String(raw);
        const message = JSON.parse(raw);
        if (message.id && this.pending.has(message.id)) {
          const pending = this.pending.get(message.id);
          this.pending.delete(message.id);
          clearTimeout(pending.timer);
          if (message.error) pending.reject(new Error(message.error.message || JSON.stringify(message.error)));
          else pending.resolve(message.result || {});
          return;
        }
        if (message.method) {
          for (const listener of this.listeners.get(message.method) || []) {
            try { listener(message.params || {}); } catch (_) {}
          }
        }
      }).catch(error => {
        report.cdpMessageError = String(error);
      });
    });
    socket.addEventListener('close', () => {
      this.closed = true;
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error('Android WebView CDP socket closed.'));
      }
      this.pending.clear();
    });
    socket.addEventListener('error', () => {
      report.cdpSocketError = 'Android WebView CDP socket error.';
    });
  }
  static async connect(url, networkOffline = true) {
    if (typeof WebSocket !== 'function') throw new Error('Node.js WebSocket API is unavailable; Node 24 is required.');
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timed out opening direct Android WebView CDP socket.')), 15000);
      socket.addEventListener('open', () => { clearTimeout(timeout); resolve(); }, { once:true });
      socket.addEventListener('error', () => { clearTimeout(timeout); reject(new Error('Could not open direct Android WebView CDP socket.')); }, { once:true });
    });
    const connection = new AndroidCdpConnection(socket);
    await connection.send('Runtime.enable');
    await connection.send('Page.enable');
    await connection.send('Network.enable');
    await connection.send('Network.emulateNetworkConditions',{
      offline:networkOffline,latency:0,
      downloadThroughput:networkOffline?0:-1,
      uploadThroughput:networkOffline?0:-1,
      connectionType:networkOffline?'none':'wifi'
    });
    report.androidDevice.webViewNetworkEmulation={method:'CDP Network.emulateNetworkConditions',offline:networkOffline};
    return connection;
  }
  on(method, listener) {
    const values = this.listeners.get(method) || [];
    values.push(listener);
    this.listeners.set(method, values);
  }
  send(method, params = {}) {
    if (this.closed) return Promise.reject(new Error('Android WebView CDP socket is closed.'));
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('CDP command timed out: ' + method));
      }, 15000);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    try { this.socket.close(); } catch (_) {}
  }
}

class AndroidWebViewLocator {
  constructor(page, selector, firstOnly = false) {
    this.page = page;
    this.selector = selector;
    this.firstOnly = firstOnly;
  }
  first() { return new AndroidWebViewLocator(this.page, this.selector, true); }
  async count() {
    return this.page.evaluate(({selector,firstOnly}) => {
      const count = window.document.querySelectorAll(selector).length;
      return firstOnly ? Math.min(count, 1) : count;
    }, {selector:this.selector, firstOnly:this.firstOnly});
  }
  async boundingBox() {
    return this.page.evaluate(({selector,firstOnly}) => {
      const nodes = window.document.querySelectorAll(selector);
      const node = nodes[firstOnly ? 0 : 0];
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return { x:rect.x, y:rect.y, width:rect.width, height:rect.height };
    }, {selector:this.selector, firstOnly:this.firstOnly});
  }
  async fill(value) {
    return this.page.evaluate(({selector,value,firstOnly}) => {
      const nodes = window.document.querySelectorAll(selector);
      const node = nodes[firstOnly ? 0 : 0];
      if (!node) throw new Error('Missing control: '+selector);
      node.focus();
      node.value = String(value);
      node.dispatchEvent(new Event('input',{bubbles:true}));
      node.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    }, {selector:this.selector, value, firstOnly:this.firstOnly});
  }
  async innerText() {
    return this.page.evaluate(({selector,firstOnly}) => {
      const nodes = window.document.querySelectorAll(selector);
      return nodes[firstOnly ? 0 : 0]?.innerText || '';
    }, {selector:this.selector, firstOnly:this.firstOnly});
  }
}

class AndroidWebViewPage {
  constructor(connection) {
    this.connection = connection;
    this.defaultTimeout = 6000;
    this.closed = false;
    connection.on('Runtime.exceptionThrown', params => {
      const error = params.exceptionDetails?.exception?.description ||
        params.exceptionDetails?.text || 'Android WebView JavaScript exception';
      report.jsErrors.push(String(error));
    });
    connection.on('Runtime.consoleAPICalled', params => {
      const type = params.type || 'log';
      const message = (params.args || []).map(arg =>
        arg.value !== undefined ? String(arg.value) : (arg.description || '')
      ).join(' ');
      const entry = { type:()=>type, text:()=>message };
      for (const listener of this.listeners.get('console') || []) {
        try { listener(entry); } catch (_) {}
      }
    });
  }
  listeners = new Map();
  on(type, listener) {
    const values = this.listeners.get(type) || [];
    values.push(listener);
    this.listeners.set(type, values);
  }
  setDefaultTimeout(ms) { this.defaultTimeout = ms; }
  locator(selector) { return new AndroidWebViewLocator(this, selector); }
  async evaluate(fn, arg) {
    const rawFunctionSource = typeof fn === 'function' ? fn.toString() : String(fn);
    const argument = arguments.length > 1 ? JSON.stringify(arg) : '';
    // Compile the complete call expression to the actual Android 8 WebView baseline.
    // Compiling only the function body places esbuild's trailing semicolon inside
    // the parentheses and causes "Unexpected token ;" in older Chromium.
    const rawExpression = typeof fn === 'function'
      ? '(' + rawFunctionSource + ')(' + argument + ')'
      : rawFunctionSource;
    const expression = typeof fn === 'function'
      ? transformSync(rawExpression, { loader: 'js', target: 'chrome69', legalComments: 'none' }).code
      : rawExpression;
    const response = await this.connection.send('Runtime.evaluate', {
      expression,
      awaitPromise:true,
      returnByValue:true,
      userGesture:true
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ||
        response.exceptionDetails.text || 'Android WebView Runtime.evaluate failed.');
    }
    const result = response.result || {};
    if (result.subtype === 'error') throw new Error(result.description || 'Android WebView evaluation error.');
    return result.value;
  }
  async waitForFunction(fn, arg, options = {}) {
    const timeout = Number(options.timeout || this.defaultTimeout);
    const end = Date.now() + timeout;
    let lastError = '';
    while (Date.now() < end) {
      try {
        const value = await this.evaluate(fn, arg);
        if (value) return value;
      } catch (error) {
        lastError = String(error);
      }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('Timed out waiting for Android WebView condition.' + (lastError ? ' ' + lastError : ''));
  }
  async waitForTimeout(ms) { await new Promise(resolve => setTimeout(resolve, ms)); }
  async screenshot(options = {}) {
    const capture = await this.connection.send('Page.captureScreenshot', {
      format:'png',
      fromSurface:true,
      captureBeyondViewport:!!options.fullPage
    });
    if (options.path) await fs.writeFile(options.path, Buffer.from(capture.data,'base64'));
    return capture.data;
  }
  async url() { return this.evaluate(() => location.href); }
  isClosed() { return this.closed || this.connection.closed; }
}

async function test(name, action) {
  try {
    const detail = await action();
    record(name, true, detail || '');
    return true;
  } catch (error) {
    record(name, false, error && error.stack ? error.stack : String(error));
    // Keep the suite independent: a failed customizer assertion must not leave
    // its modal covering later physical taps and cascading into false failures.
    try {
      if (page && !page.isClosed()) {
        const recovered = await page.evaluate(() => {
          const modal = window.document.getElementById('v22-item-modal');
          if (!modal || modal.classList.contains('hidden')) return false;
          if (typeof window.v22CloseCustomizer === 'function') window.v22CloseCustomizer();
          else modal.classList.add('hidden');
          return true;
        });
        if (recovered) {
          report.recoveryActions ||= [];
          report.recoveryActions.push({ afterTest:name, action:'closed lingering item customizer after recorded failure' });
          await page.waitForTimeout(180);
        }
      }
    } catch (recoveryError) {
      report.recoveryErrors ||= [];
      report.recoveryErrors.push({ afterTest:name, error:String(recoveryError) });
    }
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
  const output = path.join(EVIDENCE, name);
  const png = adb(['exec-out', 'screencap', '-p'], { encoding:null, timeout:15000, maxBuffer:20*1024*1024 });
  if (!Buffer.isBuffer(png) || png.length < 1000 || png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')
    throw new Error('Android screencap returned an empty or invalid PNG.');
  await fs.writeFile(output, png);
}
let webViewBounds = null;
async function captureNativeWebViewBounds(){
  let dump='';
  const attempts=[];
  for(let attempt=1;attempt<=4;attempt++){
    try{
      adb(['wait-for-device'],{timeout:20000});
      const deviceState=adb(['get-state'],{timeout:10000}).trim();
      if(deviceState!=='device')throw new Error('ADB state is '+deviceState);
      const boot=adb(['shell','getprop','sys.boot_completed'],{timeout:10000}).trim();
      if(boot!=='1')throw new Error('Android boot is not complete: '+boot);
      adb(['shell','uiautomator','dump','/sdcard/aseel-window-hierarchy.xml'],{timeout:25000,maxBuffer:8*1024*1024});
      dump=adb(['shell','cat','/sdcard/aseel-window-hierarchy.xml'],{timeout:15000,maxBuffer:8*1024*1024});
      if(!dump.includes('<hierarchy'))throw new Error('UIAutomator returned no hierarchy XML: '+dump.slice(0,500));
      report.nativeWebViewHierarchyCaptureAttempts=attempts.concat([{attempt,ok:true,deviceState,bootCompleted:boot}]);
      break;
    }catch(error){
      const detail={
        attempt,
        status:error?.status??null,
        stderr:error?.stderr?String(error.stderr).slice(0,1200):'',
        stdout:error?.stdout?String(error.stdout).slice(0,1200):'',
        message:String(error?.message||error).slice(0,1200)
      };
      attempts.push(detail);
      if(attempt<4)await new Promise(resolve=>setTimeout(resolve,900));
    }
  }
  if(!dump){
    report.nativeWebViewHierarchyCaptureAttempts=attempts;
    throw new Error('Unable to capture native Android UI hierarchy after four measured retries: '+JSON.stringify(attempts));
  }
  const nodes=[...dump.matchAll(/<node\b[^>]*>/g)].map(match=>match[0]), candidates=[];
  for(const node of nodes){
    const cls=node.match(/\bclass="([^"]+)"/), bounds=node.match(/\bbounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"/);
    if(!cls||!bounds||!/WebView/i.test(cls[1]))continue;
    const rect={left:+bounds[1],top:+bounds[2],right:+bounds[3],bottom:+bounds[4]};
    rect.width=rect.right-rect.left;rect.height=rect.bottom-rect.top;
    if(rect.width>100&&rect.height>100)candidates.push({className:cls[1],...rect});
  }
  candidates.sort((a,b)=>b.width*b.height-a.width*a.height);
  if(!candidates.length)throw new Error('UIAutomator hierarchy contains no measurable native WebView node. hierarchyHead='+dump.slice(0,4000));
  const result={...candidates[0],allWebViewNodes:candidates,source:'uiautomator-native-view-hierarchy'};
  report.nativeWebViewHierarchy={source:result.source,nodes:candidates,xmlLength:dump.length};
  return result;
}
async function discoverWebViewBounds(){
  const debug={};
  let wmSize='',wmDensity='';
  try{wmSize=adb(['shell','wm','size'],{timeout:10000});}catch(error){debug.wmSizeError=String(error);}
  try{wmDensity=adb(['shell','wm','density'],{timeout:10000});}catch(error){debug.wmDensityError=String(error);}
  const viewport=await page.evaluate(()=>({
    width:window.innerWidth,height:window.innerHeight,dpr:devicePixelRatio,
    screenWidth:screen.width,screenHeight:screen.height,screenX,screenY,
    visualViewport:window.visualViewport?{
      width:visualViewport.width,height:visualViewport.height,
      offsetTop:visualViewport.offsetTop,offsetLeft:visualViewport.offsetLeft,
      scale:visualViewport.scale
    }:null
  }));
  const sizeMatch=wmSize.match(/(?:Override|Physical) size:\s*(\d+)\s*x\s*(\d+)/i);
  const physicalWidth=sizeMatch?Number(sizeMatch[1]):Math.round(viewport.screenWidth*viewport.dpr);
  const physicalHeight=sizeMatch?Number(sizeMatch[2]):Math.round(viewport.screenHeight*viewport.dpr);
  const densityMatch=wmDensity.match(/(?:Override|Physical) density:\s*(\d+)/i);
  const density=densityMatch?Number(densityMatch[1])/160:(viewport.dpr||1);
  if(!physicalWidth||!viewport.width||!viewport.height)throw new Error('Android display geometry is unavailable: '+JSON.stringify({wmSize,wmDensity,viewport}));
  const scale=physicalWidth/viewport.width,topInset=Math.round(24*density),contentHeight=Math.round(viewport.height*scale);
  const nativeWebView=await captureNativeWebViewBounds();
  // Capture Android's actual app-window frame and system-bar frames. The prior
  // mapping inferred the WebView origin from a fixed 24dp status bar and did
  // not verify the native window's measured frame/insets.
  let windowDump='';
  try{windowDump=adb(['shell','dumpsys','window','windows'],{timeout:12000,maxBuffer:8*1024*1024});}catch(error){debug.windowDumpError=String(error);}
  const lines=windowDump.split(/\\r?\\n/);
  const appLine=lines.findIndex(line=>line.includes('com.almotamayezalaseel.falafel')&&(/MainActivity|Window\\{|mAttrs|mFrame|frame=/i.test(line)));
  const appBlock=appLine>=0?lines.slice(Math.max(0,appLine-3),Math.min(lines.length,appLine+35)).join('\\n'):'';
  const frameMatches=[...appBlock.matchAll(/(?:mFrame|frame)=\\s*\\[(-?\\d+),(-?\\d+)\\]\\[(-?\\d+),(-?\\d+)\\]/g)];
  const measuredFrame=frameMatches.length?frameMatches[frameMatches.length-1]:null;
  const barFrames=lines.filter(line=>/StatusBar|NavigationBar|InsetsSource|mStableInsets|mContentInsets|mVisibleInsets/i.test(line)).slice(0,80);
  const actualFrame=measuredFrame?{left:Number(measuredFrame[1]),top:Number(measuredFrame[2]),right:Number(measuredFrame[3]),bottom:Number(measuredFrame[4])}:null;
  webViewBounds={left:nativeWebView.left,top:nativeWebView.top,width:nativeWebView.width,height:nativeWebView.height};
  webViewBounds.right=nativeWebView.right;webViewBounds.bottom=nativeWebView.bottom;
  debug.wmSize=wmSize;debug.wmDensity=wmDensity;debug.physicalSize={width:physicalWidth,height:physicalHeight};
  debug.viewportScale=scale;debug.mappingScaleX=nativeWebView.width/viewport.width;debug.mappingScaleY=nativeWebView.height/viewport.height;
  debug.boundsSource='uiautomator-native-view-hierarchy';
  debug.assumedTopInsetPx=topInset;debug.measuredAppWindowFrame=actualFrame;debug.appWindowBlock=appBlock;
  debug.nativeWebViewBounds=nativeWebView;debug.nativeWebViewSource='uiautomator-native-view-hierarchy';
  debug.systemBarAndInsetsLines=barFrames;debug.screenshotMethod='adb exec-out screencap -p (capture is independent of CDP)';
  report.touchBoundsDebug=debug;report.touchMapping={webViewBounds,viewport};
  if(webViewBounds.width<100||webViewBounds.height<100||webViewBounds.bottom>physicalHeight+12)
    throw new Error('Calculated Android touch viewport is outside the display: '+JSON.stringify(debug));
  return viewport;
}
async function touchCoordinates(cssX, cssY, options = {}) {
  // Native hierarchy/window dumps are expensive. Keep full recalibration for
  // ordinary diagnostics, but timing-critical taps may reuse the immediately
  // preceding measured WebView frame and read the live CSS viewport only.
  const refreshNativeBounds = options.refreshNativeBounds !== false;
  const viewport = (refreshNativeBounds || !webViewBounds)
    ? await discoverWebViewBounds()
    : await page.evaluate(() => ({width:innerWidth,height:innerHeight,dpr:devicePixelRatio}));
  const live = await page.evaluate(() => ({
    width:window.innerWidth,height:window.innerHeight,
    visual:window.visualViewport?{
      width:visualViewport.width,height:visualViewport.height,
      offsetLeft:visualViewport.offsetLeft,offsetTop:visualViewport.offsetTop,
      scale:visualViewport.scale
    }:null
  }));
  if (!live.width || !live.height || !webViewBounds) throw new Error('Live WebView touch geometry is unavailable.');
  const point = {
    x:Math.round(webViewBounds.left + cssX * webViewBounds.width / live.width),
    y:Math.round(webViewBounds.top + cssY * webViewBounds.height / live.height)
  };
  if (point.x < webViewBounds.left || point.x >= webViewBounds.right ||
      point.y < webViewBounds.top || point.y >= webViewBounds.bottom) {
    throw new Error('Mapped physical tap is outside the current WebView bounds: '+JSON.stringify({point,webViewBounds,viewport,live}));
  }
  report.lastTouchCalibration={point,webViewBounds,viewport,live,calibratedAt:Date.now()};
  return point;
}
async function tap(selector, label, position = {x:0.5,y:0.5}, options = {}) {
  const locator = page.locator(selector).first();
  if (!(await locator.count())) throw new Error('Missing control: ' + selector);
  // The bottom bar is fixed to the WebView viewport. A prior customizer or
  // menu search can leave the document scrolled; restore the page origin with
  // real Android swipes before validating and tapping a fixed navigation item.
  if (/^#bnav-(home|menu|cart|chat|orders|profile)$/.test(selector)) {
    for (let n=0;n<10;n++) {
      const top=await page.evaluate(()=>Math.max(window.document.scrollingElement?.scrollTop||0,window.document.body?.scrollTop||0,window.document.documentElement?.scrollTop||0));
      if (top<=8) break;
      await swipeViewport('down','restore page top before '+label+' '+(n+1));
      await page.waitForTimeout(100);
    }
    const remaining=await page.evaluate(()=>Math.max(window.document.scrollingElement?.scrollTop||0,window.document.body?.scrollTop||0,window.document.documentElement?.scrollTop||0));
    if (remaining>8) throw new Error('Cannot establish page-top precondition before fixed navigation tap '+label+': scrollTop='+remaining);
  }
  if (selector !== '#v5490-settings-sidebar-button') await page.evaluate(({selector}) => {
    const element = window.document.querySelector(selector);
    if (!element) return;
    // Reveal the target through every genuinely scrollable ancestor first.
    // WebView 69 may not consistently choose the nested drawer as the
    // scrollIntoView container when the page itself has also been scrolled.
    let parent = element.parentElement;
    while (parent && parent !== window.document.body && parent !== window.document.documentElement) {
      const style = getComputedStyle(parent);
      const canScroll = /(auto|scroll|overlay)/.test(style.overflowY) &&
        parent.scrollHeight > parent.clientHeight + 2;
      if (canScroll) {
        const pr = parent.getBoundingClientRect();
        const tr = element.getBoundingClientRect();
        if (tr.bottom > pr.bottom - 8) parent.scrollTop += tr.bottom - pr.bottom + 16;
        else if (tr.top < pr.top + 8) parent.scrollTop -= pr.top - tr.top + 16;
      }
      parent = parent.parentElement;
    }
    element.scrollIntoView({block:'center',inline:'nearest',behavior:'auto'});
  }, {selector});
  await page.waitForTimeout(180);
  const box = await locator.boundingBox();
  if (!box || box.width <= 0 || box.height <= 0) {
    const geometry = await page.evaluate(selector => {
      const el=window.document.querySelector(selector),r=el?.getBoundingClientRect(),cs=el?getComputedStyle(el):null;
      const ancestors=[];let node=el;
      for(let depth=0;node&&depth<12;depth++,node=node.parentElement){
        const st=getComputedStyle(node),br=node.getBoundingClientRect();
        ancestors.push({tag:node.tagName,id:node.id||'',className:String(node.className||''),
          rect:{x:br.x,y:br.y,width:br.width,height:br.height},display:st.display,visibility:st.visibility,
          position:st.position,overflow:st.overflow,overflowY:st.overflowY,transform:st.transform,
          contentVisibility:st.contentVisibility,minHeight:st.minHeight,height:st.height,
          scrollHeight:node.scrollHeight,clientHeight:node.clientHeight});
      }
      return {exists:!!el,rect:r?{x:r.x,y:r.y,width:r.width,height:r.height,top:r.top,right:r.right,bottom:r.bottom,left:r.left}:null,
        className:String(el?.className||''),hidden:el?.hidden??null,display:cs?.display||null,visibility:cs?.visibility||null,
        position:cs?.position||null,zIndex:cs?.zIndex||null,pointerEvents:cs?.pointerEvents||null,
        activeTabs:[...window.document.querySelectorAll('.tab-section.active[id^="tab-"]')].map(n=>n.id),
        navActive:[...window.document.querySelectorAll('.nav-item.active')].map(n=>n.id),
        cartTab:(()=>{const n=window.document.getElementById('tab-cart'),b=n?.getBoundingClientRect(),c=n?getComputedStyle(n):null;
          return n?{className:n.className,rect:{x:b.x,y:b.y,width:b.width,height:b.height},display:c.display,visibility:c.visibility,overflow:c.overflow,scrollHeight:n.scrollHeight,clientHeight:n.clientHeight}:null;})(),
        viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,scrollY:scrollY,activeElement:document.activeElement?.id||document.activeElement?.tagName||''},
        ancestors,
        scroll:{document:window.document.scrollingElement?.scrollTop||0,body:window.document.body?.scrollTop||0,html:window.document.documentElement?.scrollTop||0},
        sidebarOpen:window.document.getElementById('sidebar')?.classList.contains('open')||false,
        backdropOpen:window.document.getElementById('sidebar-backdrop')?.classList.contains('open')||false};
    },selector);
    throw new Error('Control has no visible touch bounds: '+selector+'; diagnostics='+JSON.stringify(geometry));
  }
  const cssX = box.x + box.width * (position.x ?? 0.5);
  const cssY = box.y + box.height * (position.y ?? 0.5);
  const snapshot = () => page.evaluate(() => {
    const chat=window.document.getElementById('tab-chat');
    return {
      activeTabs:[...document.querySelectorAll('.tab-section.active[id^="tab-"]')].map(el=>el.id),
      navActive:[...document.querySelectorAll('.nav-item.active')].map(el=>el.id),
      chatOpen:!!chat?.classList.contains('extra20-chat-open'),
      chatDisplay:chat?getComputedStyle(chat).display:'missing',
      bodyChatMode:window.document.body.classList.contains('extra20-chat-mode'),
      activeElement:window.document.activeElement?.id||window.document.activeElement?.tagName||''
    };
  });
  const before=await snapshot();
  const targetGeometryBefore=await page.evaluate(({x,y,selector})=>{
    const target=window.document.querySelector(selector),rect=target?.getBoundingClientRect(),element=window.document.elementFromPoint(x,y);
    const r=rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height,top:rect.top,right:rect.right,bottom:rect.bottom,left:rect.left}:null;
    const ancestors=[];
    let node=target;
    for(let depth=0;node&&depth<9;depth++,node=node.parentElement){
      const cs=getComputedStyle(node),ar=node.getBoundingClientRect();
      ancestors.push({tag:node.tagName,id:node.id||'',className:String(node.className||'').slice(0,100),
        rect:{x:ar.x,y:ar.y,width:ar.width,height:ar.height},position:cs.position,transform:cs.transform,
        overflowY:cs.overflowY,scrollTop:node.scrollTop||0,scrollHeight:node.scrollHeight||0,clientHeight:node.clientHeight||0});
    }
    return {rect:r,center:{x,y},viewport:{width:window.innerWidth,height:window.innerHeight,dpr:devicePixelRatio,
      scrollY:window.scrollY,pageYOffset:window.pageYOffset,documentScrollTop:window.document.scrollingElement?.scrollTop||0,
      bodyScrollTop:window.document.body?.scrollTop||0,htmlScrollTop:window.document.documentElement?.scrollTop||0,
      screen:{width:screen.width,height:screen.height},visual:window.visualViewport?{
        width:visualViewport.width,height:visualViewport.height,offsetTop:visualViewport.offsetTop,
        offsetLeft:visualViewport.offsetLeft,scale:visualViewport.scale}:null},
      ancestors,hitStack:window.document.elementsFromPoint(x,y).slice(0,6).map(el=>({tag:el.tagName,id:el.id,cls:String(el.className||'').slice(0,120)})),
      hit:element?.id||element?.getAttribute('aria-label')||element?.tagName||'none'};
  },{x:cssX,y:cssY,selector});
  const sidebarDebug = selector.includes('sidebar-backdrop') ? await page.evaluate(() => {
    const el=window.document.querySelector('.sidebar-backdrop'),r=el?.getBoundingClientRect(),open=window.document.getElementById('sidebar')?.classList.contains('open')===true;
    const point=r?{x:r.left+r.width/2,y:r.top+r.height/2}:null,hit=point?window.document.elementFromPoint(point.x,point.y):null;
    return {open,backdropExists:!!el,rect:r?{x:r.x,y:r.y,width:r.width,height:r.height,top:r.top,right:r.right,bottom:r.bottom,left:r.left}:null,
      display:el?getComputedStyle(el).display:'missing',visibility:el?getComputedStyle(el).visibility:'missing',zIndex:el?getComputedStyle(el).zIndex:'missing',
      centerHit:hit?{tag:hit.tagName,id:hit.id,className:String(hit.className||'')}:null};
  }) : null;
  const hit = await page.evaluate(({x,y,selector}) => {
    const target=window.document.querySelector(selector), element=window.document.elementFromPoint(x,y);
    return {
      target:target?.id||target?.getAttribute('aria-label')||target?.tagName||'missing',
      hit:element?.id||element?.getAttribute('aria-label')||element?.tagName||'none',
      receivesTouch:!!(target&&element&&(target===element||target.contains(element)))
    };
  }, {x:cssX,y:cssY,selector});
  if (!hit.receivesTouch) {
    if (selector==='#v5490-settings-sidebar-button') {
      await screenshot(page,'settings-touch-failure-state.png').catch(()=>{});
      report.settingsTouchFailure={hit,targetGeometryBefore,sidebarDebug};
    }
    throw new Error('Touch target is obscured: '+JSON.stringify({hit,sidebarDebug,targetGeometryBefore}));
  }
  const point = await touchCoordinates(cssX,cssY,{refreshNativeBounds:options.refreshNativeBounds !== false});
  const expectedTab = /^#bnav-(home|menu|cart|chat|orders|profile)$/.exec(selector)?.[1] || null;
  const tapStartedAt = Date.now();
  adb(['shell', 'input', 'tap', String(point.x), String(point.y)]);
  // Measure only from the real Android touch command until the WebView reports
  // the requested tab active. Do not include UIAutomator/dumpsys evidence reads.
  if (expectedTab) {
    await page.waitForFunction(tab => window.document.getElementById('tab-' + tab)?.classList.contains('active') === true,
      expectedTab, {timeout: options.responseTimeoutMs || 3000});
  } else {
    await page.waitForTimeout(350);
  }
  const tapResponseMs = Date.now() - tapStartedAt;
  const after=await snapshot();
  const nativeWebViewAfter=options.lightweight ? null : await captureNativeWebViewBounds();
  const targetGeometryAfter=await page.evaluate(({x,y,selector})=>{
    const target=window.document.querySelector(selector),rect=target?.getBoundingClientRect(),element=window.document.elementFromPoint(x,y);
    return {rect:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height,top:rect.top,right:rect.right,bottom:rect.bottom,left:rect.left}:null,
      viewport:{width:window.innerWidth,height:window.innerHeight,dpr:devicePixelRatio,visual:window.visualViewport?{
        width:visualViewport.width,height:visualViewport.height,offsetTop:visualViewport.offsetTop,
        offsetLeft:visualViewport.offsetLeft,scale:visualViewport.scale}:null},
      hit:element?.id||element?.getAttribute('aria-label')||element?.tagName||'none'};
  },{x:cssX,y:cssY,selector});
  let windowAfter='';
  if (!options.lightweight) {
    try{windowAfter=adb(['shell','dumpsys','window','windows'],{timeout:12000,maxBuffer:8*1024*1024});}
    catch(error){windowAfter='ERROR '+String(error);}
  }
  const afterWindowLines=windowAfter.split(/\\r?\\n/);
  const afterAppLine=afterWindowLines.findIndex(line=>line.includes('com.almotamayezalaseel.falafel')&&(/MainActivity|Window\\{|mAttrs|mFrame|frame=/i.test(line)));
  const afterWindowBlock=afterAppLine>=0?afterWindowLines.slice(Math.max(0,afterAppLine-3),Math.min(afterWindowLines.length,afterAppLine+35)).join('\\n'):'';
  const expected = expectedTab ? {tab:'tab-'+expectedTab} :
    selector==='#header-robot-btn' ? {assistant:true} :
    selector==='button[onclick="openSidebar()"]' ? {sidebar:true} :
    selector==='.sidebar-backdrop' ? {sidebarClosed:true} :
    selector==='#v5490-settings-sidebar-button' ? {settings:true} : null;
  if (expected?.tab && !after.activeTabs.includes(expected.tab)) {
    throw new Error('Physical tap did not open the requested tab '+expected.tab+': '+JSON.stringify({before,after,hit,point}));
  }
  if (expected?.assistant && !(after.chatOpen && after.bodyChatMode)) {
    throw new Error('Physical tap did not open the assistant: '+JSON.stringify({before,after,hit,point}));
  }
  if (expected?.sidebar && !(await page.evaluate(()=>window.document.getElementById('sidebar')?.classList.contains('open')===true))) {
    throw new Error('Physical tap did not open the sidebar drawer.');
  }
  if (expected?.sidebarClosed && (await page.evaluate(()=>window.document.getElementById('sidebar')?.classList.contains('open')===true))) {
    throw new Error('Physical tap did not close the sidebar drawer.');
  }
  if (expected?.settings && !(await page.evaluate(()=>window.document.getElementById('v555-settings-overlay')?.classList.contains('open')===true))) {
    throw new Error('Physical tap did not open settings.');
  }
  const record={label,selector,cssX,cssY,androidX:point.x,androidY:point.y,hit,before,after,expected,webViewBounds,
    tapResponseMs,
    calibration:report.lastTouchCalibration,targetGeometryBefore,targetGeometryAfter,
    nativeWebViewBefore:report.touchBoundsDebug?.nativeWebViewBounds||null,nativeWebViewAfter,
    androidWindowFrameBefore:report.touchBoundsDebug?.measuredAppWindowFrame||null,
    androidWindowBlockAfter:afterWindowBlock,
    systemBarAndInsetsBefore:report.touchBoundsDebug?.systemBarAndInsetsLines||[]};
  report.lastTap=record;
  report.tapHistory ||= [];
  report.tapHistory.push(record);
  report.tapResponseHistory ||= [];
  report.tapResponseHistory.push({label,responseMs:tapResponseMs});
  process.stdout.write('TAP_RESPONSE '+label+' '+tapResponseMs+'ms\\n');
  return record;
}
async function tapWithTopOffsetFallback(selector,label,expected){
  await page.evaluate(({selector})=>{
    const target=window.document.querySelector(selector),label=target&&target.closest('label');
    (label||target)?.scrollIntoView({block:'center',inline:'nearest',behavior:'auto'});
  },{selector});
  await page.waitForTimeout(180);
  const geometry=await page.evaluate(({selector})=>{
    const target=window.document.querySelector(selector);if(!target)return null;
    const label=target.closest('label'),rect=target.getBoundingClientRect(),labelRect=label?.getBoundingClientRect();
    return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,
      labelX:labelRect?.x??null,labelY:labelRect?.y??null,labelWidth:labelRect?.width??null,labelHeight:labelRect?.height??null,
      direction:label?getComputedStyle(label).direction:'ltr',disabled:!!target.disabled,viewportHeight:window.innerHeight};
  },{selector});
  if(!geometry||geometry.width<=0||geometry.height<=0)throw new Error('No visible touch geometry for '+selector);
  if(geometry.disabled)throw new Error('Consent checkbox is still disabled: '+selector);
  if(!webViewBounds)await discoverWebViewBounds();
  const viewport=await page.evaluate(()=>({width:window.innerWidth,height:window.innerHeight}));
  const inputPoint={x:geometry.x+geometry.width/2,y:geometry.y+geometry.height/2};
  const labelPoint=geometry.labelWidth?{
    x:geometry.direction==='rtl'?geometry.labelX+geometry.labelWidth-12:geometry.labelX+12,
    y:geometry.labelY+geometry.labelHeight/2
  }:inputPoint;
  const attempts=[];
  for(const css of [inputPoint,labelPoint]){
    const point=await touchCoordinates(css.x,css.y);
    adb(['shell','input','tap',String(point.x),String(point.y)]);
    await page.waitForTimeout(450);
    const state=await page.evaluate(({expected,cssX,cssY})=>{
      const checkbox=window.document.getElementById('policy-consent-check-v21'),modal=window.document.getElementById('privacy-policy-modal');
      const modalHidden=!modal||getComputedStyle(modal).display==='none',hit=window.document.elementFromPoint(cssX,cssY);
      return {checkboxChecked:checkbox?.checked===true,checkboxDisabled:checkbox?.disabled===true,
        continueDisabled:window.document.getElementById('policy-accept-v21')?.disabled===true,
        modalHidden,homeActive:window.document.getElementById('tab-home')?.classList.contains('active')===true,
        hit:hit?.id||hit?.tagName||'none',
        reached:expected==='checked'?(checkbox?.checked===true):(modalHidden&&window.document.getElementById('tab-home')?.classList.contains('active')===true)};
    },{expected,cssX:css.x,cssY:css.y});
    attempts.push({method:'adb-input-tap',css,point,state,webViewBounds});
    report.lastTap={label,selector,geometry,attempts:attempts.slice(),webViewBounds};
    if(state.reached)return state;
    // Retry through Android WebView's touch input domain when emulator display
    // insets differ from the calculated ADB screen coordinates.
    await page.connection.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:css.x,y:css.y}]});
    await page.connection.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForTimeout(300);
    const touchState=await page.evaluate(({expected})=>{
      const checkbox=window.document.getElementById('policy-consent-check-v21'),modal=window.document.getElementById('privacy-policy-modal');
      const modalHidden=!modal||getComputedStyle(modal).display==='none';
      return {checkboxChecked:checkbox?.checked===true,checkboxDisabled:checkbox?.disabled===true,
        continueDisabled:window.document.getElementById('policy-accept-v21')?.disabled===true,modalHidden,
        homeActive:window.document.getElementById('tab-home')?.classList.contains('active')===true,
        reached:expected==='checked'?(checkbox?.checked===true):(modalHidden&&window.document.getElementById('tab-home')?.classList.contains('active')===true)};
    },{expected});
    attempts.push({method:'android-webview-cdp-touch',css,state:touchState});
    report.lastTap={label,selector,geometry,attempts:attempts.slice(),webViewBounds};
    if(touchState.reached)return touchState;
  }
  throw new Error('Android WebView touch did not complete '+label+': '+JSON.stringify(attempts));
}
async function swipeWithin(selector, label, direction='up') {
  const locator=page.locator(selector).first();
  if(!(await locator.count()))throw new Error('Missing scroll container: '+selector);
  const box=await locator.boundingBox();
  if(!box||box.width<=0||box.height<=0)throw new Error('Scroll container has no visible bounds: '+selector);
  const cssX=box.x+box.width*0.5;
  const startRatio=direction==='up'?0.82:0.22;
  const endRatio=direction==='up'?0.22:0.82;
  const start=await touchCoordinates(cssX,box.y+box.height*startRatio);
  const end=await touchCoordinates(cssX,box.y+box.height*endRatio);
  report.lastSwipe={label,selector,start,end,direction};
  adb(['shell','input','swipe',String(start.x),String(start.y),String(end.x),String(end.y),'480']);
  await page.waitForTimeout(220);
}
async function scrollContainerToEndByTouch(selector,label) {
  let previous=-1,unchanged=0;
  for(let i=0;i<24;i++){
    const state=await page.evaluate(selector=>{
      const el=window.document.querySelector(selector);
      return el?{top:el.scrollTop,client:el.clientHeight,height:el.scrollHeight}:null;
    },selector);
    if(!state)throw new Error('Scroll container disappeared: '+selector);
    if(state.top+state.client>=state.height-8)return {swipes:i,scrollTop:state.top,scrollHeight:state.height};
    if(state.top===previous)unchanged++;else unchanged=0;
    if(unchanged>=3)throw new Error('Physical swipe did not advance the policy text: '+JSON.stringify(state));
    previous=state.top;
    await swipeWithin(selector,label+' '+(i+1),'up');
  }
  const finalState=await page.evaluate(selector=>{
    const el=window.document.querySelector(selector);
    return el?{top:el.scrollTop,client:el.clientHeight,height:el.scrollHeight}:null;
  },selector);
  if(!finalState||finalState.top+finalState.client<finalState.height-8)throw new Error('Policy text did not reach its end by physical swipes: '+JSON.stringify(finalState));
  return {swipes:24,scrollTop:finalState.top,scrollHeight:finalState.height};
}
async function tapTabFromDifferentState(tab,label){
  const alreadyActive=await page.evaluate(name=>window.document.getElementById('tab-'+name)?.classList.contains('active')===true,tab);
  if(alreadyActive){const other=tab==='menu'?'home':'menu';await tap('#bnav-'+other,'establish different starting tab before '+label);await waitTab(other);}
  await tap('#bnav-'+tab,label);
}
async function swipeElementHorizontally(selector,direction,label){
  const box=await page.locator(selector).first().boundingBox();
  if(!box||box.width<100||box.height<18)throw new Error('Swipe target has no useful visible area: '+selector+' '+JSON.stringify(box));
  const y=box.y+box.height*.5;
  const fromX=direction==='left'?box.x+box.width*.82:box.x+box.width*.18;
  const toX=direction==='left'?box.x+box.width*.18:box.x+box.width*.82;
  const start=await touchCoordinates(fromX,y),end=await touchCoordinates(toX,y);
  report.lastSwipe={label,selector,direction,cssStart:{x:fromX,y},cssEnd:{x:toX,y},physicalStart:start,physicalEnd:end,webViewBounds};
  adb(['shell','input','swipe',String(start.x),String(start.y),String(end.x),String(end.y),'420']);
  await page.waitForTimeout(500);
}
async function swipeViewport(direction,label){
  const viewport=await page.evaluate(()=>({width:window.innerWidth,height:window.innerHeight}));
  const x=Math.round(viewport.width*.5),startY=Math.round(viewport.height*(direction==='up'?.82:.22)),endY=Math.round(viewport.height*(direction==='up'?.22:.82));
  const start=await touchCoordinates(x,startY),end=await touchCoordinates(x,endY);
  report.lastSwipe={label,direction,cssStart:{x,y:startY},cssEnd:{x,y:endY},physicalStart:start,physicalEnd:end,webViewBounds};
  adb(['shell','input','swipe',String(start.x),String(start.y),String(end.x),String(end.y),'480']);
  await page.waitForTimeout(350);
}
async function waitTab(id) {
  try {
    await page.waitForFunction(tab => window.document.getElementById('tab-' + tab)?.classList.contains('active') === true,
      id, { timeout: 7000 });
  } catch (_) {
    const state=await page.evaluate(() => ({
      activeTabs:[...document.querySelectorAll('.tab-section.active[id^="tab-"]')].map(el=>el.id),
      navActive:[...document.querySelectorAll('.nav-item.active')].map(el=>el.id),
      chatOpen:window.document.getElementById('tab-chat')?.classList.contains('extra20-chat-open')===true,
      chatDisplay:window.document.getElementById('tab-chat')?getComputedStyle(window.document.getElementById('tab-chat')).display:'missing',
      bodyChatMode:window.document.body.classList.contains('extra20-chat-mode'),
      focus:window.document.activeElement?.id||window.document.activeElement?.tagName||'',
      router:window.AseelAndroidSafeInteractions?.getState?.()||null
    }));
    throw new Error('Timed out waiting for tab '+id+': '+JSON.stringify(state));
  }
}
let browser;
let page;
let devtoolsPortForwarded = false;

async function connectToCurrentWebView(){
 const target=await waitUntil(async()=>{const response=await fetch('http://127.0.0.1:9222/json/list');if(!response.ok)return null;const targets=await response.json();return targets.find(item=>item.type==='page'&&item.webSocketDebuggerUrl&&/localhost/i.test(item.url||''))||targets.find(item=>item.type==='page'&&item.webSocketDebuggerUrl)||null;},45000,'Android WebView page target after load/reload');
 const hadPage=!!report.androidDevice.webViewUrl;browser=await AndroidCdpConnection.connect(target.webSocketDebuggerUrl,webViewNetworkOffline);page=new AndroidWebViewPage(browser);page.setDefaultTimeout(6000);
 if(hadPage)report.androidDevice.webViewReconnections=Number(report.androidDevice.webViewReconnections||0)+1;report.androidDevice.webViewUrl=target.url||'';
 page.on('pageerror',error=>report.jsErrors.push(String(error&&error.stack||error)));
 page.on('console',message=>{if(message.type()==='error'&&/Uncaught|ReferenceError|TypeError|SyntaxError|is not a function|Cannot read properties/i.test(message.text()))report.consoleErrors.push(message.text());});
 webViewBounds=null;return target;
}
async function restartAppForFreshOnlineLaunch(trackNoTouch = false){
 const previousPid=report.androidDevice.appPid||'';
 // Calibrate against the currently visible native WebView BEFORE stopping it.
 // The same Activity, orientation, screen insets and device clock are reused by the fresh process.
 await discoverWebViewBounds();
 const preflightBounds=webViewBounds?{...webViewBounds}:null;
 const preflightViewport=await page.evaluate(()=>{
  const hitPoint=selector=>{
   const el=document.querySelector(selector),r=el?.getBoundingClientRect();
   if(!el||!r)return {exists:false};
   const x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y),cs=getComputedStyle(el);
   return {exists:true,x,y,width:r.width,height:r.height,
    visible:r.width>0&&r.height>0&&cs.display!=='none'&&cs.visibility!=='hidden'&&cs.pointerEvents!=='none',
    receivesTouch:!!(hit&&(hit===el||el.contains(hit)))};
  };
  return {browserNow:Date.now(),width:innerWidth,height:innerHeight,
   menu:hitPoint('#bnav-menu'),home:hitPoint('#bnav-home')};
 });
 const preflightNodeNow=Date.now();
 const browserNodeClockOffsetMs=Number(preflightViewport.browserNow)-preflightNodeNow;
 if(!preflightBounds||!preflightViewport.width||!preflightViewport.height||!preflightViewport.menu?.visible||!preflightViewport.menu?.receivesTouch||!preflightViewport.home?.visible||!preflightViewport.home?.receivesTouch||!Number.isFinite(browserNodeClockOffsetMs))
  throw new Error('Could not calibrate native WebView bounds and device clock before fresh online launch: '+JSON.stringify({preflightBounds,preflightViewport,browserNodeClockOffsetMs}));
 if(browser){try{await browser.close();}catch(_){}}
 browser=null;page=null;webViewBounds=null;
 if(devtoolsPortForwarded){try{adb(['forward','--remove','tcp:9222']);}catch(_){}devtoolsPortForwarded=false;}
 adb(['shell','am','force-stop',APP_ID]);
 await waitUntil(()=>{
  try{return adb(['shell','pidof',APP_ID]).trim()?null:'stopped';}
  catch(_){return 'stopped';}
 },20000,'old Android app process to stop before fresh online launch');
 adb(['shell','monkey','-p',APP_ID,'-c','android.intent.category.LAUNCHER','1'],{timeout:20000});
 const pid=await waitUntil(()=>{
  try{return adb(['shell','pidof',APP_ID]).trim()||null;}
  catch(_){return null;}
 },30000,'fresh online Android app process');
 const socketName=await waitUntil(()=>{
  try{
   const unixSockets=adb(['shell','cat','/proc/net/unix'],{timeout:12000});
   const matches=[...unixSockets.matchAll(/(?:@|\/)webview_devtools_remote_(\d+)/g)].map(match=>({
    name:'webview_devtools_remote_'+match[1],pid:match[1]
   }));
   return matches.find(match=>pid.split(/\s+/).includes(match.pid))?.name||null;
  }catch(_){return null;}
 },60000,'fresh online WebView remote debugging socket');
 adb(['forward','tcp:9222','localabstract:'+socketName]);
 devtoolsPortForwarded=true;
 report.androidDevice.previousAppPid=previousPid;
 report.androidDevice.onlineFreshLaunch={
  pid,socketName,networkMode:'online-cdp-and-android-radio',
  preflightCalibration:{webViewBounds:preflightBounds,viewport:preflightViewport,
    browserNodeClockOffsetMs,measuredAtNode:preflightNodeNow}
 };
 await connectToCurrentWebView();
 if(process.env.ASEEL_ANDROID_RENDER_AB==='true'){
  const renderAb=await page.evaluate(()=>{
   const id='aseel-android-render-ab';
   let style=document.getElementById(id);
   if(!style){
    style=document.createElement('style');style.id=id;
    style.textContent='html.aseel-native-android #main-header,html.aseel-native-android .bottom-nav{will-change:auto!important;transition:none!important}';
    (document.head||document.documentElement).appendChild(style);
   }
   const header=getComputedStyle(document.getElementById('main-header')||document.documentElement);
   const nav=document.querySelector('.bottom-nav');
   const diagnostics={enabled:true,styleInstalled:!!style,headerWillChange:header.willChange,headerTransition:header.transition,navWillChange:nav?getComputedStyle(nav).willChange:'missing',navTransition:nav?getComputedStyle(nav).transition:'missing',preservesTransforms:true};
   window.__ASEEL_ANDROID_RENDER_AB__=diagnostics;
   return diagnostics;
  });
  report.androidDevice.onlineRenderAB=renderAb;
 }
 // The WebView is recreated in the same Activity window; retain the native bounds
 // already measured before launch, rather than running UIAutomator during the startup window.
 webViewBounds=preflightBounds;
 try{
  await page.connection.send('Profiler.enable');
  await page.connection.send('Profiler.setSamplingInterval',{interval:1000});
  await page.connection.send('Profiler.start');
  report.androidDevice.onlineFreshLaunch.profilerStarted=true;
 }catch(error){
  report.androidDevice.onlineFreshLaunch.profilerWarning=String(error);
 }
 // When requested, attach the idle monitor before waiting for the main UI
 // readiness event. CDP/WebView reconnection can complete after mainUiReadyAt;
 // starting later would falsely shorten a ten-second no-input observation.
 if(trackNoTouch){
  await page.evaluate(()=>{
   const watch={
    startedAt:Date.now(),lastBeat:performance.now(),lastFrame:performance.now(),
    ticks:0,frameCount:0,maxTimerGapMs:0,maxFrameGapMs:0,longTasks:[],
    timer:null,rafId:0,observer:null
   };
   watch.timer=setInterval(()=>{
    const now=performance.now(),gap=now-watch.lastBeat;
    watch.lastBeat=now;watch.ticks++;
    watch.maxTimerGapMs=Math.max(watch.maxTimerGapMs,gap);
   },100);
   const frame=now=>{
    const gap=now-watch.lastFrame;watch.lastFrame=now;watch.frameCount++;
    watch.maxFrameGapMs=Math.max(watch.maxFrameGapMs,gap);
    watch.rafId=requestAnimationFrame(frame);
   };
   watch.rafId=requestAnimationFrame(frame);
   try{
    watch.observer=new PerformanceObserver(list=>{
     for(const entry of list.getEntries())watch.longTasks.push({
      duration:Math.round(entry.duration),startTime:Math.round(entry.startTime)
     });
    });
    watch.observer.observe({entryTypes:['longtask']});
   }catch(error){watch.observerError=String(error);}
   window.__ASEEL_CONNECTED_IDLE_WATCH__=watch;
   window.__ASEEL_CONNECTED_IDLE_PROBE__=new Promise(resolve=>{
    const xhr=new XMLHttpRequest();
    xhr.open('GET','https://cvoicturjwrzqnqufjwu.supabase.co/rest/v1/app_settings?select=key&limit=1',true);
    xhr.timeout=5000;
    xhr.onload=()=>resolve({reachable:true,status:xhr.status});
    xhr.onerror=()=>resolve({reachable:false,kind:'network-error'});
    xhr.ontimeout=()=>resolve({reachable:false,kind:'timeout'});
    try{xhr.send();}catch(error){resolve({reachable:false,kind:String(error&&error.message||error)});}
   });
  });
 }
 // Do not wait for every secondary local-boot flag before scheduling the
 // first native tap. The acceptance target is measured from mainUiReadyAt;
 // waiting for appItems/Supabase compatibility to settle here can miss the
 // 5.5-second touch window even when the home UI is already visible.
 const mainUiReadySignal=await page.waitForFunction(()=>{
  const startup=window.__ASEEL_NATIVE_STARTUP_STABILITY__?.getDiagnostics?.()||null;
  const at=Number(startup?.mainUiReadyAt||0);
  if(at<=0)return null;
  if(!window.__ASEEL_ONLINE_STARTUP_LONG_TASKS__){
   window.__ASEEL_ONLINE_STARTUP_LONG_TASKS__=[];
   try{
    const observer=new PerformanceObserver(list=>{
     for(const entry of list.getEntries()){
      const attribution=Array.isArray(entry.attribution)?entry.attribution.map(item=>({
       name:item.name||'',entryType:item.entryType||'',containerType:item.containerType||'',
       containerName:item.containerName||'',containerId:item.containerId||'',containerSrc:item.containerSrc||''
      })):[];
      window.__ASEEL_ONLINE_STARTUP_LONG_TASKS__.push({
       duration:Math.round(entry.duration),startTime:Math.round(entry.startTime),attribution
      });
     }
    });
    observer.observe({entryTypes:['longtask']});
   }catch(_){}
  }
  if(!window.__ASEEL_FRESH_ONLINE_PROBE__){
   window.__ASEEL_FRESH_ONLINE_PROBE__=new Promise(resolve=>{
    const xhr=new XMLHttpRequest();
    xhr.open('GET','https://cvoicturjwrzqnqufjwu.supabase.co/rest/v1/app_settings?select=key&limit=1',true);
    xhr.timeout=8000;
    xhr.onload=()=>resolve({reachable:true,status:xhr.status});
    xhr.onerror=()=>resolve({reachable:false,kind:'network-error'});
    xhr.ontimeout=()=>resolve({reachable:false,kind:'timeout'});
    try{xhr.send();}catch(error){resolve({reachable:false,kind:String(error&&error.message||error)});}
   });
  }
  return {
   mainUiReadyAt:at,activeTab:document.querySelector('.tab-section.active[id^="tab-"]')?.id||'',
   online:navigator.onLine,startup,
   legacyStartupSkipped:window.__ASEEL_55_5_LEGACY_STARTUP_SKIPPED__===true,
   startupOwner:window.__ASEEL_55_5_NATIVE_STARTUP_OWNER__||'',
   startupGate:!!window.AseelStartupGate,
   width:innerWidth,height:innerHeight
  };
 },null,{timeout:45000});
 report.androidDevice.onlineFreshLaunch.mainUiReadySignal=mainUiReadySignal;
 if(process.env.ASEEL_ANDROID_RENDER_AB==='true'){
  const renderAb=await page.evaluate(()=>{
   let style=document.getElementById('aseel-android-render-ab');
   if(!style){style=document.createElement('style');style.id='aseel-android-render-ab';style.textContent='html.aseel-native-android #main-header,html.aseel-native-android .bottom-nav{will-change:auto!important;transition:none!important}';(document.head||document.documentElement).appendChild(style);}
   const header=getComputedStyle(document.getElementById('main-header')||document.documentElement),nav=document.querySelector('.bottom-nav');
   const value={enabled:true,styleInstalled:!!style,headerWillChange:header.willChange,headerTransition:header.transition,navWillChange:nav?getComputedStyle(nav).willChange:'missing',navTransition:nav?getComputedStyle(nav).transition:'missing',preservesTransforms:true,reappliedAfterMainUiReady:true};
   window.__ASEEL_ANDROID_RENDER_AB__=value;return value;
  });
  report.androidDevice.onlineRenderAB=renderAb;
 }
 report.androidDevice.appPid=pid;
 report.androidDevice.webViewSocket=socketName;
 return mainUiReadySignal;
}

async function stopOnlineStartupProfile(){
 const state=report.androidDevice?.onlineFreshLaunch;
 if(!state?.profilerStarted||state.profilerStopped||!page?.connection)return null;
 try{
  const result=await page.connection.send('Profiler.stop');
  const profile=result?.profile||{};
  const samples=Array.isArray(profile.samples)?profile.samples:[];
  const nodes=Array.isArray(profile.nodes)?profile.nodes:[];
  const sampleCounts=new Map();
  for(const nodeId of samples)sampleCounts.set(nodeId,(sampleCounts.get(nodeId)||0)+1);
  const topFunctions=nodes.map(node=>({
    id:node.id,
    functionName:node.callFrame?.functionName||'(anonymous)',
    url:node.callFrame?.url||'',
    lineNumber:Number(node.callFrame?.lineNumber??-1)+1,
    columnNumber:Number(node.callFrame?.columnNumber??-1)+1,
    samples:sampleCounts.get(node.id)||Number(node.hitCount||0)
  })).filter(node=>node.samples>0).sort((a,b)=>b.samples-a.samples).slice(0,40);
  await fs.writeFile(path.join(EVIDENCE,'online-startup-v8-profile.json'),JSON.stringify(profile,null,2));
  state.profilerStopped=true;
  state.cpuProfile={sampleCount:samples.length,nodeCount:nodes.length,topFunctions};
  return state.cpuProfile;
 }catch(error){
  state.profileError=String(error&&error.stack||error);
  state.profilerStopped=true;
  return null;
 }
}

async function waitForAndroidLocalStartup(timeoutMs=45000){
 const end=Date.now()+timeoutMs;let last={};
 while(Date.now()<end){
  try{
   if(!page||page.isClosed())await connectToCurrentWebView();
   last=await page.evaluate(()=>{
      const compatibility={
        globalThis:typeof globalThis!=='undefined'&&globalThis===window,
        fromEntries:typeof Object.fromEntries==='function',
        allSettled:typeof Promise.allSettled==='function',
        arrayFlat:typeof Array.prototype.flat==='function',
        matchAll:typeof String.prototype.matchAll==='function',
        abortSignalTimeout:!!(window.AbortSignal&&typeof window.AbortSignal.timeout==='function')
      };
      const androidJsTarget=(window.document.querySelector('meta[name="aseel-android-js-target"]')||{}).content||'';
      return {
        readyState:window.document.readyState,
        nativeAndroid:!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()&&window.Capacitor.getPlatform&&window.Capacitor.getPlatform()==='android'),
        appItemsReady:Array.isArray(window.appItems)&&window.appItems.length>0,
        itemCount:Array.isArray(window.appItems)?window.appItems.length:0,
        supabaseSdkReady:!!(window.supabase&&window.supabase.createClient),
        supabaseClientReady:!!window.supabaseClientV45,
        localBoot:window.__ASEEL_LOCAL_BOOT_READY__||null,
        startupGateReady:!!window.AseelStartupGate,
        policyControlsReady:!!window.document.getElementById('policy-consent-check-v21')&&!!window.document.getElementById('policy-accept-v21'),
        policyVisible:!!window.document.getElementById('privacy-policy-modal')&&getComputedStyle(window.document.getElementById('privacy-policy-modal')).display!=='none',
        startupOverlayVisible:!!window.document.getElementById('aseel-local-startup-overlay'),
        androidJsTarget:androidJsTarget,
        compatibility:compatibility,
        chrome69CompatibilityReady:androidJsTarget==='chrome69'&&Object.keys(compatibility).every(function(key){return compatibility[key]===true;})
      };
    });
   report.bootDiagnostics=last;
   if(last.readyState==='complete'&&last.appItemsReady&&last.startupGateReady&&last.policyControlsReady&&last.localBoot?.completed&&last.chrome69CompatibilityReady)return last;
  }catch(error){report.bootLastError=String(error);if(!page||page.isClosed()||/execution context|target closed|websocket|socket/i.test(String(error))){await new Promise(resolve=>setTimeout(resolve,350));try{await connectToCurrentWebView();}catch(reconnectError){report.bootReconnectError=String(reconnectError);}}}
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 throw new Error('Android local startup timed out. Components: '+JSON.stringify(last)+'; CDP: '+String(report.bootLastError||'none'));
}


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
  enableOfflineModeForTest();
  await new Promise(resolve => setTimeout(resolve, 1200));
  adb(['shell', 'am', 'force-stop', APP_ID]);
  adb(['shell', 'monkey', '-p', APP_ID, '-c', 'android.intent.category.LAUNCHER', '1'], { timeout: 20000 });
  report.videoRecordingStarted = false;
  report.videoRecordingWarning = 'Disabled during responsiveness benchmark to avoid adding emulator graphics load; PNG screenshots and logs remain enabled.';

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

  // The native first-run cleanup can reload WebView once; reconnect to the new CDP page target.
  await connectToCurrentWebView();
  const boot=await waitForAndroidLocalStartup(45000);report.androidDevice.startupDiagnostics=boot;
  record('Android WebView boots with cached local menu and privacy gate while offline',boot.nativeAndroid&&boot.itemCount>=10&&boot.localBoot?.localReady===true&&boot.policyVisible,JSON.stringify(boot));
  record('Bundled Supabase SDK and client initialize locally without a CDN',boot.supabaseSdkReady&&boot.supabaseClientReady,JSON.stringify({sdk:boot.supabaseSdkReady,client:boot.supabaseClientReady}));
  record('Android 8 Chrome 69 JavaScript APIs are available',boot.chrome69CompatibilityReady,JSON.stringify({target:boot.androidJsTarget,compatibility:boot.compatibility}));
  record('Local startup splash is bounded and independent from cloud',boot.localBoot?.completed===true&&Number(boot.localBoot.elapsedMs)<=2500&&!boot.startupOverlayVisible,JSON.stringify(boot.localBoot));
  const nativeStartupOwnership=await page.evaluate(()=>({
    nativeAndroid:window.Capacitor?.isNativePlatform?.()===true&&window.Capacitor?.getPlatform?.()==='android',
    legacySkipped:window.__ASEEL_55_5_LEGACY_STARTUP_SKIPPED__===true,
    owner:window.__ASEEL_55_5_NATIVE_STARTUP_OWNER__||'',
    startupGate:!!window.AseelStartupGate
  }));
  record('Native Android uses the single 55.11 startup coordinator',
    nativeStartupOwnership.nativeAndroid&&nativeStartupOwnership.legacySkipped&&
    nativeStartupOwnership.owner==='APP_STARTUP_GATE_V55_11.js'&&nativeStartupOwnership.startupGate,
    JSON.stringify(nativeStartupOwnership));
  if(!boot.nativeAndroid||boot.itemCount<10||!boot.localBoot?.localReady||!boot.policyControlsReady||!boot.supabaseClientReady||!boot.chrome69CompatibilityReady)throw new Error('Android local startup prerequisites failed: '+JSON.stringify(boot));
  await screenshot(page,'01-first-screen.png');
  const browserNetworkState = await page.evaluate(async () => {
    const hint = { online: navigator.onLine, type: navigator.connection && navigator.connection.type || null,
      effectiveType: navigator.connection && navigator.connection.effectiveType || null };
    const probe = await new Promise(resolve => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', 'https://cvoicturjwrzqnqufjwu.supabase.co/rest/v1/app_settings?select=key&limit=1', true);
      xhr.timeout = 5000;
      xhr.onload = () => resolve({ reachable: true, status: xhr.status });
      xhr.onerror = () => resolve({ reachable: false, kind: 'network-error' });
      xhr.ontimeout = () => resolve({ reachable: false, kind: 'timeout' });
      try { xhr.send(); } catch (error) { resolve({ reachable: false, kind: String(error && error.message || error) }); }
    });
    return { online: hint.online, type: hint.type, effectiveType: hint.effectiveType, probe: probe };
  });
  report.androidDevice.browserNetworkState = browserNetworkState;
  const isolation = report.androidDevice.networkIsolation || {};
  // Some Android emulator images do not expose the legacy global wifi_on setting
  // even after svc/cmd wifi disable succeeded. Confirm actual isolation using the
  // airplane-mode state, WebView's navigator.onLine, and a real HTTPS reachability probe.
  const offlineConfirmed = isolation.airplaneMode === '1' &&
    browserNetworkState.online === false &&
    browserNetworkState.probe && browserNetworkState.probe.reachable === false;
  record('WebView is offline by real network probe before local interaction tests', offlineConfirmed,
    JSON.stringify({ browserNetworkState: browserNetworkState, emulator: isolation }));
  if (!offlineConfirmed) throw new Error('Could not confirm actual offline connectivity from WebView: ' +
    JSON.stringify({ browserNetworkState: browserNetworkState, isolation: isolation }));


  await test('Cloud owner release is honored across devices while legacy release flags stay ignored',async()=>{
    const value=await page.evaluate(async()=>{
      const keys=['alaseel_prelaunch_open_lock_v1','alaseel_prelaunch_open_released_v1',
        'alaseel_prelaunch_open_owner_released_v2','alaseel_prelaunch_open_trial_migrated_v2',
        'alaseel_v47_hours_mode','alaseel_restaurant_open_status_v40','alaseel_v47_hours_config',
        'alaseel_v47_hours_pending'];
      const saved=Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)]));
      const oldFetch=window.fetch;
      const oldPause=window.v45ShouldPauseBackgroundCloud;
      try{
        // Mock only the app_settings read; the rest of the acceptance run remains offline.
        window.v45ShouldPauseBackgroundCloud=()=>false;
        localStorage.setItem('alaseel_prelaunch_open_lock_v1','true');
        localStorage.setItem('alaseel_prelaunch_open_released_v1','true');
        localStorage.setItem('alaseel_prelaunch_open_owner_released_v2','false');
        localStorage.setItem('alaseel_prelaunch_open_trial_migrated_v2','true');
        localStorage.setItem('alaseel_v47_hours_mode',JSON.stringify('manual'));
        localStorage.setItem('alaseel_restaurant_open_status_v40',JSON.stringify('open'));
        localStorage.setItem('alaseel_v47_hours_pending',JSON.stringify(false));
        let remoteConfig={openTime:'09:00',closeTime:'22:00',days:[],dailyHours:{},prelaunchOpenReleased:true};
        window.fetch=async(url,options)=>{
          if(String(url).includes('/rest/v1/app_settings?key=in.('))return {
            ok:true,status:200,json:async()=>[
              {key:'restaurant_hours_config',value:JSON.stringify(remoteConfig)},
              {key:'restaurant_hours_mode',value:'auto'},
              {key:'restaurant_status',value:'auto'},
              {key:'restaurant_sync_mode',value:'active'}
            ]
          };
          return oldFetch.apply(window,arguments);
        };
        // Old cloud/local release markers must not override the pre-launch trial lock.
        await window.v47RefreshCloudSettings?.();
        const legacy={
          locked:window.v47PrelaunchOpenLocked?.()===true,
          ownerRelease:localStorage.getItem('alaseel_prelaunch_open_owner_released_v2'),
          mode:JSON.parse(localStorage.getItem('alaseel_v47_hours_mode')||'null'),
          status:JSON.parse(localStorage.getItem('alaseel_restaurant_open_status_v40')||'null'),
          available:window.v47IsServiceAvailable?.()===true,
          banner:window.document.getElementById('v40-restaurant-status')?.textContent||''
        };
        // Only the new explicit owner decision may release the trial lock on another device.
        remoteConfig={openTime:'09:00',closeTime:'22:00',days:[],dailyHours:{},prelaunchTrialReleasedByOwner:true};
        await window.v47RefreshCloudSettings?.();
        return {
          legacy,
          current:{
            locked:window.v47PrelaunchOpenLocked?.()===true,
            releaseFlag:localStorage.getItem('alaseel_prelaunch_open_owner_released_v2'),
            mode:JSON.parse(localStorage.getItem('alaseel_v47_hours_mode')||'null'),
            status:JSON.parse(localStorage.getItem('alaseel_restaurant_open_status_v40')||'null'),
            available:window.v47IsServiceAvailable?.()===true,
            banner:window.document.getElementById('v40-restaurant-status')?.textContent||''
          }
        };
      }finally{
        window.fetch=oldFetch;
        window.v45ShouldPauseBackgroundCloud=oldPause;
        for(const key of keys){const value=saved[key];if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}
        window.v47ApplySharedSettings?.();
      }
    });
    const legacy=value.legacy||{},current=value.current||{};
    if(!legacy.locked||legacy.ownerRelease!=='false'||legacy.mode!=='manual'||legacy.status!=='open'||
       !legacy.available||String(legacy.banner).trim()!=='مفتوح')
      throw new Error('Legacy cloud/local release marker incorrectly released the trial lock: '+JSON.stringify(legacy));
    if(current.locked||current.releaseFlag!=='true'||current.mode!=='auto'||current.status!=='auto'||current.available)
      throw new Error('Explicit cloud owner release did not sync to the other device: '+JSON.stringify(current));
    return JSON.stringify(value);
  });
  await test('Pre-sync preview detects an empty queue and reports that no repeat sync is needed',async()=>{
    const value=await page.evaluate(async()=>{
      const pending=window.v546GetPendingDetails?.()||[],preview=await window.v546PrepareSync?.();
      return {pendingCount:pending.length,previewNoChanges:preview?.noChanges===true,previewCount:preview?.count};
    });
    if(value.pendingCount!==0||!value.previewNoChanges||value.previewCount!==0)throw new Error(JSON.stringify(value));
    return JSON.stringify(value);
  });
  await test('Pre-sync preview lists exact pending content IDs and invalidates changed content',async()=>{
    const value=await page.evaluate(async()=>{
      const key='alaseel_v46_content_pending',previous=localStorage.getItem(key);
      try{
        localStorage.setItem(key,JSON.stringify([{id:'qa-content-581',section_key:'qa',item_key:'content-title',content_text:'QA only'}]));
        const details=window.v546GetPendingDetails?.()||[],preview=await window.v546PrepareSync?.();
        const item=details.find(x=>String(x.id)==='qa-content-581');
        return {count:details.length,id:item?.id||null,category:item?.category||null,signature:preview?.signature||null};
      }finally{if(previous===null)localStorage.removeItem(key);else localStorage.setItem(key,previous);}
    });
    if(value.id!=='qa-content-581'||value.category!=='content'||!value.signature)throw new Error(JSON.stringify(value));
    return JSON.stringify(value);
  });

  await test('Verified owner edit triggers debounced automatic cloud synchronization',async()=>{
    const value=await page.evaluate(async()=>{
      const api=window.AseelSharedCloudSyncV57;
      if(!api?.getState)throw new Error('Shared sync runtime is not installed.');
      const originals={
        isOwner:window.v45IsCloudOwner,verified:window.v21OwnerIsVerified,token:window.v21OwnerToken,
        sync:window.v54SyncAllNow,pause:window.v45ShouldPauseBackgroundCloud,offlineOwner:window.v45OfflineOwnerMode,
        queue:localStorage.getItem('alaseel_offline_sync_queue_v45'),
        menu:localStorage.getItem('almutamayiz_items_v16'),
        baseline:localStorage.getItem('alaseel_offline_menu_baseline_v45'),
        offlineIntent:sessionStorage.getItem('v45_offline_owner_active'),
        online:Object.getOwnPropertyDescriptor(navigator,'onLine')
      };
      const calls=[],before=api.getState().ownerAttempts;
      try{
        Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});
        window.v45OfflineOwnerMode=false;sessionStorage.removeItem('v45_offline_owner_active');
        window.v45ShouldPauseBackgroundCloud=()=>false;
        window.v45IsCloudOwner=()=>true;window.v21OwnerIsVerified=()=>true;window.v21OwnerToken=()=>'qa-mock-owner-session';
        window.v54SyncAllNow=async(scope)=>{calls.push(scope);return true;};
        localStorage.setItem('alaseel_offline_sync_queue_v45',JSON.stringify({almutamayiz_items_v16:true}));
        const items=Array.isArray(window.appItems)?window.appItems:[];
        window.appItems=items.concat([{id:9900581,name:'QA local-only marker',price:1,category:'qa',description:'',img:'',isUnavailable:false}]);
        localStorage.setItem('almutamayiz_items_v16',JSON.stringify(window.appItems));
        await new Promise(resolve=>setTimeout(resolve,1450));
        const state=api.getState();
        return {attempts:state.ownerAttempts-before,lastResult:state.lastOwnerResult,scopes:calls,ownerVerified:state.ownerVerified};
      }finally{
        window.v45IsCloudOwner=()=>false;
        if(originals.queue===null)localStorage.removeItem('alaseel_offline_sync_queue_v45');else localStorage.setItem('alaseel_offline_sync_queue_v45',originals.queue);
        if(originals.menu===null)localStorage.removeItem('almutamayiz_items_v16');else localStorage.setItem('almutamayiz_items_v16',originals.menu);
        if(originals.baseline===null)localStorage.removeItem('alaseel_offline_menu_baseline_v45');else localStorage.setItem('alaseel_offline_menu_baseline_v45',originals.baseline);
        if(originals.offlineIntent===null)sessionStorage.removeItem('v45_offline_owner_active');else sessionStorage.setItem('v45_offline_owner_active',originals.offlineIntent);
        window.appItems=JSON.parse(originals.menu||'[]');
        if(originals.online)Object.defineProperty(navigator,'onLine',originals.online);else delete navigator.onLine;
        window.v45IsCloudOwner=originals.isOwner;window.v21OwnerIsVerified=originals.verified;
        window.v21OwnerToken=originals.token;window.v54SyncAllNow=originals.sync;window.v45ShouldPauseBackgroundCloud=originals.pause;window.v45OfflineOwnerMode=originals.offlineOwner;
      }
    });
    if(value.attempts!==1||value.lastResult!==true||value.scopes.length!==1||value.scopes[0]!=='all'||!value.ownerVerified)
      throw new Error(JSON.stringify(value));
    return JSON.stringify(value);
  });
  await test('V57 sync runtime stays idle for an unauthenticated offline customer',async()=>{
    const value=await page.evaluate(()=>{const api=window.AseelSharedCloudSyncV57,state=api?.getState?.()||{};return {installed:api?.installed===true,pollIntervalMs:state.pollIntervalMs,ownerVerified:state.ownerVerified,scheduled:api?.schedule?.('qa-no-owner')===true};});
    if(!value.installed||value.pollIntervalMs!==45000||value.scheduled)throw new Error(JSON.stringify(value));return JSON.stringify(value);
  });
  if (EXPECT_AUTO_HOURS) {
    await test('Pre-launch service stays available until the owner explicitly enables the schedule', async () => {
      const value = await page.evaluate(() => {
        const readStored=key=>{const raw=localStorage.getItem(key);if(raw===null)return null;try{return JSON.parse(raw);}catch(_){return raw;}};
        const editor=window.document.getElementById('v56-hours-config'),selector=window.document.getElementById('v56-store-status');
        const oldConfig=readStored('alaseel_v47_hours_config')||{};
        localStorage.setItem('alaseel_v47_hours_config',JSON.stringify({...oldConfig,prelaunchOpenReleased:true}));
        localStorage.setItem('alaseel_prelaunch_open_released_v1',JSON.stringify(true));
        window.v47ApplySharedSettings?.();
        return {legacyReleaseIgnored:window.v47PrelaunchOpenLocked?.()===true,lock:window.v47PrelaunchOpenLocked?.()===true,mode:readStored('alaseel_v47_hours_mode'),
          status:readStored('alaseel_restaurant_open_status_v40'),checker:typeof window.v47IsServiceAvailable==='function',
          available:window.v47IsServiceAvailable?.()===true,banner:window.document.getElementById('v40-restaurant-status')?.textContent||'',
          hoursEditorVisible:!!editor&&getComputedStyle(editor).display!=='none',statusOptions:[...(selector?.options||[])].map(option=>option.value)};
      });
      if(!value.legacyReleaseIgnored||!value.lock||value.mode!=='manual'||value.status!=='open'||!value.checker||!value.available||
        value.banner.trim()!=='مفتوح'||!value.hoursEditorVisible||value.statusOptions.join(',')!=='auto,open,closed')throw new Error(JSON.stringify(value));
      return JSON.stringify(value);
    });

    await test('Automatic hours and manual closure work locally while offline', async () => {
      const value = await page.evaluate(() => {
        const config = {
          openTime:'00:00', closeTime:'23:59',
          days:['Sat','Sun','Mon','Tue','Wed','Thu','Fri'], dailyHours:{}
        };
        localStorage.setItem('alaseel_v47_hours_config', JSON.stringify({...config,prelaunchTrialReleasedByOwner:true}));
        localStorage.setItem('alaseel_v47_hours_mode',JSON.stringify('auto'));
        localStorage.setItem('alaseel_restaurant_open_status_v40',JSON.stringify('auto'));
        window.v47ApplySharedSettings?.();
        const automaticOpen = window.v47IsServiceAvailable?.() === true;
        localStorage.setItem('alaseel_v47_hours_mode',JSON.stringify('manual'));
        localStorage.setItem('alaseel_restaurant_open_status_v40',JSON.stringify('closed'));
        window.v47ApplySharedSettings?.();
        const manuallyClosed = window.v47IsServiceAvailable?.() === false;
        const closedBanner = window.document.getElementById('v40-restaurant-status')?.textContent || '';
        const closedBannerCapturedWhileClosed = closedBanner.trim()==='مغلق';
        localStorage.setItem('alaseel_v47_hours_mode',JSON.stringify('manual'));
        localStorage.setItem('alaseel_restaurant_open_status_v40',JSON.stringify('open'));
        window.v47ApplySharedSettings?.();
        const manuallyOpened = window.v47IsServiceAvailable?.() === true;
        const openBanner = window.document.getElementById('v40-restaurant-status')?.textContent || '';
        localStorage.setItem('alaseel_v47_hours_mode',JSON.stringify('auto'));
        localStorage.setItem('alaseel_restaurant_open_status_v40',JSON.stringify('auto'));
        window.v47ApplySharedSettings?.();
        return {automaticOpen,manuallyClosed,manuallyOpened,closedBanner,openBanner,closedBannerCapturedWhileClosed};
      });
      if (!value.automaticOpen || !value.manuallyClosed || !value.manuallyOpened || !value.closedBannerCapturedWhileClosed ||
          value.openBanner.trim()!=='مفتوح' || value.closedBanner.trim()!=='مغلق') throw new Error(JSON.stringify(value));
      return JSON.stringify(value);
    });
  } else {
    const legacyHours = await page.evaluate(() => ({
      mode:localStorage.getItem('alaseel_v47_hours_mode'),
      status:localStorage.getItem('alaseel_restaurant_open_status_v40'),
      banner:window.document.getElementById('v40-restaurant-status')?.textContent||''
    }));
    record('Legacy schedule state captured for baseline comparison', true, JSON.stringify(legacyHours));
  }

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

  const router = await page.evaluate(() => {
    const nav=window.document.querySelector('.bottom-nav');
    const modal=window.document.getElementById('privacy-policy-modal');
    const navZ=Number.parseInt(getComputedStyle(nav).zIndex||'0',10)||0;
    const modalZ=Number.parseInt(getComputedStyle(modal).zIndex||'0',10)||0;
    return {
      installed: window.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.installed === true,
      version: window.AseelAndroidSafeInteractions?.version || '',
      bottomNavOnBody: window.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.bottomNavOnBody === true,
      bottomNavZIndex: nav?.style.zIndex || getComputedStyle(nav).zIndex || '',
      navZ,
      modalZ,
      modalAboveBottomNav: !modal || getComputedStyle(modal).display === 'none' || modalZ > navZ
    };
  });
  record('Android router matches the selected source checkpoint',
    router.installed === EXPECT_SAFE_ROUTER &&
      (!EXPECT_SAFE_ROUTER || (router.version === '55.16.0' && router.bottomNavOnBody &&
        router.bottomNavZIndex === '2000' && router.modalAboveBottomNav)),
    JSON.stringify(router));
  if (boot.policyVisible) {
    record('Privacy modal is layered above the bottom navigation',
      router.modalAboveBottomNav,
      JSON.stringify({modalZ:router.modalZ,navZ:router.navZ}));
  }

  if (boot.policyVisible) {
    await test('Native Android defers hidden menu and sidebar imagery until requested', async () => {
      const state=await page.evaluate(()=>({
        nativeAndroid:!!(window.Capacitor&&window.Capacitor.isNativePlatform?.()&&window.Capacitor.getPlatform?.()==='android'),
        menuCards:document.querySelectorAll('#menu-items-grid .product-card').length,
        menuImages:document.querySelectorAll('#menu-items-grid img').length,
        homeCards:document.querySelectorAll('#home-items-grid .product-card').length,
        sidebarBackground:getComputedStyle(document.getElementById('sidebar-cover')||document.body).backgroundImage,
        chatRobotLoading:document.querySelector('#tab-chat img[src*="assistant-robot-gold"]')?.getAttribute('loading')||'missing',
        ownerWorkspaceCreated:!!document.getElementById('p7-admin-layout'),
        renderGuard:window.__ASEEL_NATIVE_RENDER_GUARD__?{
          installed:window.__ASEEL_NATIVE_RENDER_GUARD__.installed,
          blocked:window.__ASEEL_NATIVE_RENDER_GUARD__.blocked
        }:null
      }));
      if(!state.nativeAndroid)throw new Error('Native Android environment was not detected.');
      if(state.menuCards||state.menuImages||state.homeCards||state.sidebarBackground!=='none'||state.chatRobotLoading!=='lazy'||
       state.ownerWorkspaceCreated||state.renderGuard?.installed!==true)
        throw new Error('Hidden media was rendered/loaded before customer interaction: '+JSON.stringify(state));
      return JSON.stringify(state);
    });

    const consentPassed=await test('Privacy policy can be read to the end and accepted using Android touch input', async () => {
      const initialConsent=await page.evaluate(()=>({
        checkboxDisabled:window.document.getElementById('policy-consent-check-v21')?.disabled===true,
        buttonDisabled:window.document.getElementById('policy-accept-v21')?.disabled===true
      }));
      const scroll=initialConsent.checkboxDisabled
        ? await scrollContainerToEndByTouch('#privacy-policy-content','read privacy policy')
        : {swipes:0,scrollTop:null,scrollHeight:null,reason:'this source checkpoint does not require a read-to-end gate'};
      await page.waitForFunction(() => {
        const checkbox=window.document.getElementById('policy-consent-check-v21');
        return !!checkbox&&!checkbox.disabled;
      }, null, { timeout:4000 });
      await tapWithTopOffsetFallback('#policy-consent-check-v21','privacy checkbox','checked');
      await tapWithTopOffsetFallback('#policy-accept-v21','privacy consent','accepted');
      await screenshot(page, '02-home-after-consent.png');
      return 'home opened after '+scroll.swipes+' physical swipes';
    });
    if(!consentPassed)throw new Error('The first-launch privacy gate did not complete; later button tests were skipped to avoid false cascade failures.');
  } else {
    record('Privacy consent already accepted on this fresh test install', true, 'No consent modal displayed');
  }

  await test('Offline Android home stays alive for 10 seconds with zero user input', async () => {
    const pidBefore=adb(['shell','pidof',APP_ID]).trim();
    const nativeFrameReset=resetNativeFrameObservation();
    const waitMs=await page.evaluate(()=>{
      const startup=window.__ASEEL_NATIVE_STARTUP_STABILITY__?.getDiagnostics?.()||null;
      const readyAt=Number(startup?.mainUiReadyAt||0);
      if(!readyAt)throw new Error('Missing native mainUiReadyAt; cannot time the no-input launch window.');
      const watch={startedAt:Date.now(),readyAt,lastBeat:performance.now(),ticks:0,maxTimerGapMs:0,
        maxFrameGapMs:0,frameCount:0,lastFrame:performance.now(),longTasks:[],timer:null,rafId:0,observer:null};
      watch.timer=setInterval(()=>{
        const now=performance.now(),gap=now-watch.lastBeat;watch.lastBeat=now;watch.ticks++;
        watch.maxTimerGapMs=Math.max(watch.maxTimerGapMs,gap);
      },100);
      const frame=now=>{
        const gap=now-watch.lastFrame;watch.lastFrame=now;watch.frameCount++;
        watch.maxFrameGapMs=Math.max(watch.maxFrameGapMs,gap);
        watch.rafId=requestAnimationFrame(frame);
      };
      watch.rafId=requestAnimationFrame(frame);
      try{
        watch.observer=new PerformanceObserver(list=>{
          for(const entry of list.getEntries())watch.longTasks.push({
            duration:Math.round(entry.duration),startTime:Math.round(entry.startTime)
          });
        });
        watch.observer.observe({entryTypes:['longtask']});
      }catch(error){watch.observerError=String(error);}
      window.__ASEEL_OFFLINE_NO_TOUCH_WATCH__=watch;
      return Math.max(0,10000-(Date.now()-readyAt))+200;
    });
    // Deliberately do not send taps, swipes, keyboard events, or DOM mutations
    // during this interval. The app must keep its JS and paint loops alive alone.
    await page.waitForTimeout(waitMs);
    const result=await page.evaluate(()=>{
      const watch=window.__ASEEL_OFFLINE_NO_TOUCH_WATCH__||{};
      if(watch.timer)clearInterval(watch.timer);
      if(watch.rafId)cancelAnimationFrame(watch.rafId);
      watch.observer?.disconnect();
      const startup=window.__ASEEL_NATIVE_STARTUP_STABILITY__?.getDiagnostics?.()||null;
      return {
        elapsedSinceMainUiReadyMs:startup?.mainUiReadyAt?Date.now()-startup.mainUiReadyAt:0,
        ticks:watch.ticks||0,frameCount:watch.frameCount||0,
        maxTimerGapMs:Math.round(watch.maxTimerGapMs||0),
        maxFrameGapMs:Math.round(watch.maxFrameGapMs||0),
        longTasks:(watch.longTasks||[]).filter(item=>Number(item.duration)>=1000),
        observerError:watch.observerError||'',
        online:navigator.onLine,visibility:document.visibilityState,
        activeTab:document.querySelector('.tab-section.active[id^="tab-"]')?.id||'',
        startup
      };
    });
    result.nativeFrameReset=nativeFrameReset;
    result.nativeFrameStats=await captureNativeFrameObservation('offline-10-second-idle',pidBefore);
    const pidAfter=adb(['shell','pidof',APP_ID]).trim();
    result.pidBefore=pidBefore;result.pidAfter=pidAfter;result.sameProcess=!!pidBefore&&pidBefore===pidAfter;
    report.androidDevice.offlineNoTouchIdle=result;
    const expectedTicks=Math.min(85,Math.max(1,Math.floor(waitMs/150)));
    const expectedFrames=Math.min(150,Math.max(1,Math.floor(waitMs/55)));
    if(result.elapsedSinceMainUiReadyMs<10000||result.ticks<expectedTicks||result.frameCount<expectedFrames||
       result.maxTimerGapMs>1500||result.maxFrameGapMs>1500||result.longTasks.length||
       result.nativeFrameStats.nativeFreezeDetected||
       result.online!==false||result.visibility!=='visible'||result.activeTab!=='tab-home'||!result.sameProcess){
      throw new Error('Offline app froze or stopped painting during the 10-second zero-input launch window: '+JSON.stringify(result));
    }
    return JSON.stringify(result);
  });

  await test('After the offline 10-second idle wait, menu, home and Android Back respond', async () => {
    const menuTap=await tap('#bnav-menu','first real menu touch after 10-second offline idle',
      {x:0.5,y:0.5},{refreshNativeBounds:false,lightweight:true,responseTimeoutMs:2500});
    const menuMs=menuTap.tapResponseMs;
    const menuRenderStarted=Date.now();
    await page.waitForFunction(()=>document.querySelectorAll('#menu-items-grid .product-card').length>0,null,{timeout:4000});
    const menuRenderMs=Date.now()-menuRenderStarted;
    const homeTap=await tap('#bnav-home','home touch after offline idle menu touch',
      {x:0.5,y:0.5},{refreshNativeBounds:false,lightweight:true,responseTimeoutMs:2500});
    const homeMs=homeTap.tapResponseMs;
    const homeRenderStarted=Date.now();
    await page.waitForFunction(()=>document.querySelectorAll('#home-items-grid .product-card').length>0,null,{timeout:4000});
    const homeRenderMs=Date.now()-homeRenderStarted;
    const started=Date.now();
    adb(['shell','input','keyevent','4']);
    await page.waitForFunction(()=>{
      const modal=document.getElementById('exit-app-modal');
      return !!modal&&!modal.classList.contains('hidden')&&getComputedStyle(modal).display!=='none';
    },null,{timeout:5000});
    const backMs=Date.now()-started;
    await screenshot(page,'offline-10-second-idle-exit-prompt.png');
    await tap('#exit-app-modal button[onclick="stayInApp()"]','stay in app after offline idle exit prompt');
    await page.waitForFunction(()=>document.getElementById('tab-home')?.classList.contains('active')===true,null,{timeout:4000});
    const result={menuMs,homeMs,menuRenderMs,homeRenderMs,backPromptMs:backMs,exitPromptVisible:true};
    report.androidDevice.offlineIdleInteractions=result;
    if(menuMs>7000||homeMs>7000||backMs>5000)throw new Error('Offline post-idle controls exceeded their response windows: '+JSON.stringify(result));
    return JSON.stringify(result);
  });

  await test('Offline guest remains responsive after a 36-second post-entry wait', async () => {
    await page.evaluate(() => {
      const watch={startedAt:Date.now(),lastBeat:performance.now(),maxGapMs:0,gaps:[],longTasks:[],mutationRecords:0,addedNodes:0,ticks:0,timer:null,observer:null,mutationObserver:null};
      watch.timer=setInterval(()=>{
        const now=performance.now(),gap=now-watch.lastBeat;watch.lastBeat=now;watch.ticks++;
        if(gap>watch.maxGapMs)watch.maxGapMs=gap;
        if(gap>500)watch.gaps.push(Math.round(gap));
        if(watch.gaps.length>30)watch.gaps.shift();
      },100);
      try{watch.observer=new PerformanceObserver(list=>{for(const entry of list.getEntries())watch.longTasks.push(Math.round(entry.duration));});watch.observer.observe({entryTypes:['longtask']});}catch(_){}
      try{watch.mutationObserver=new MutationObserver(records=>{watch.mutationRecords+=records.length;for(const record of records)watch.addedNodes+=record.addedNodes?.length||0;});watch.mutationObserver.observe(document.body,{childList:true,subtree:true});}catch(_){}
      window.__ASEEL_OFFLINE_DWELL_WATCH__=watch;
    });
    await page.waitForTimeout(6000);
    await tap('#bnav-menu','offline delayed menu tap after six seconds');await waitTab('menu');
    await page.waitForTimeout(6000);
    await tap('#bnav-home','offline delayed home tap after twelve seconds');await waitTab('home');
    await page.waitForTimeout(6000);
    await swipeElementHorizontally('.bottom-nav','left','offline bottom swipe home to menu after eighteen seconds');await waitTab('menu');
    await page.waitForTimeout(6000);
    await swipeElementHorizontally('.bottom-nav','left','offline bottom swipe menu to cart after twenty-four seconds');await waitTab('cart');
    await page.waitForTimeout(6000);
    await swipeElementHorizontally('.bottom-nav','right','offline bottom swipe cart to menu after thirty seconds');await waitTab('menu');
    await page.waitForTimeout(6000);
    await swipeElementHorizontally('.bottom-nav','right','offline bottom swipe menu to home after thirty-six seconds');await waitTab('home');
    const result=await page.evaluate(()=>{
      const watch=window.__ASEEL_OFFLINE_DWELL_WATCH__||{};
      if(watch.timer)clearInterval(watch.timer);
      watch.observer?.disconnect();watch.mutationObserver?.disconnect();
      return {elapsedMs:Date.now()-(watch.startedAt||Date.now()),ticks:watch.ticks||0,maxGapMs:Math.round(watch.maxGapMs||0),gaps:watch.gaps||[],longTasks:(watch.longTasks||[]).filter(ms=>ms>=1000),mutationRecords:watch.mutationRecords||0,addedNodes:watch.addedNodes||0,online:navigator.onLine,activeTab:document.querySelector('.tab-section.active[id^="tab-"]')?.id||'',swipe:window.AseelSwipeNavigation?.getState?.()||null,cloud:window.AseelSharedCloudSyncV57?.getState?.()||null,startup:window.__ASEEL_NATIVE_STARTUP_STABILITY__?.getDiagnostics?.()||null,realtime:window.__ASEEL_MENU_IMAGE_LIVE_SYNC__?{status:window.__ASEEL_MENU_IMAGE_LIVE_SYNC__.status,reconnectCount:window.__ASEEL_MENU_IMAGE_LIVE_SYNC__.reconnectCount}:null};
    });
    report.androidDevice.offlineDwell=result;
    if(result.online!==false||result.elapsedMs<35000||result.maxGapMs>1500||result.longTasks.length||result.activeTab!=='tab-home'||!result.swipe?.installed||result.swipe.navigationCount<4||
      !result.startup||result.startup.refreshStarted!==false||result.startup.refreshDeferred!==true||result.startup.refreshSkippedReason!=='offline-at-startup-release'||
      !result.realtime||result.realtime.reconnectCount!==0||result.realtime.status!=='waiting-online')
      throw new Error('Offline dwell, deferred cloud work, idle Realtime, or post-wait navigation failed: '+JSON.stringify(result));
    return JSON.stringify(result);
  });

  await enableOnlineModeForTest();
  const onlineStartupStable = await test('Connected native startup stays responsive across the first cloud refresh window', async () => {
    const onlineNetwork = await page.evaluate(async () => {
      const attempts = [];
      for (let index = 0; index < 18; index++) {
        const result = await new Promise(resolve => {
          const xhr = new XMLHttpRequest();
          xhr.open('GET', 'https://cvoicturjwrzqnqufjwu.supabase.co/rest/v1/app_settings?select=key&limit=1', true);
          xhr.timeout = 2500;
          xhr.onload = () => resolve({ reachable:true, status:xhr.status });
          xhr.onerror = () => resolve({ reachable:false, kind:'network-error' });
          xhr.ontimeout = () => resolve({ reachable:false, kind:'timeout' });
          try { xhr.send(); } catch (error) { resolve({ reachable:false, kind:String(error && error.message || error) }); }
        });
        attempts.push(result);
        if (result.reachable) return { ...result, attempts:index+1, history:attempts };
        await new Promise(resolve => setTimeout(resolve, 900));
      }
      return { reachable:false, kind:'network-unavailable-after-retries', attempts:attempts.length, history:attempts };
    });
    report.androidDevice.onlineStartupProbe = onlineNetwork;
    if (!onlineNetwork.reachable) throw new Error('Emulator internet probe did not reach Supabase REST after CDP/Wi-Fi reconnect: ' + JSON.stringify(onlineNetwork));
    // Reopen from a stopped process while Android Wi-Fi and CDP stay online.
    // This tests the reported 5–7 second freeze on a true fresh connected launch.
    const mainUiReadySignal=await restartAppForFreshOnlineLaunch();
    const preflight=report.androidDevice.onlineFreshLaunch.preflightCalibration;
    const freshOnlineProbe={...mainUiReadySignal};
    const mainUiReadyAt=Number(freshOnlineProbe.startup?.mainUiReadyAt||0);
    if(!freshOnlineProbe.online||!mainUiReadyAt||
       freshOnlineProbe.legacyStartupSkipped!==true||
       freshOnlineProbe.startupOwner!=='APP_STARTUP_GATE_V55_11.js'||
       freshOnlineProbe.startupGate!==true)
      throw new Error('Fresh online launch did not use the single native startup coordinator: '+JSON.stringify(freshOnlineProbe));
    report.androidDevice.onlineFreshLaunch.startupProbe={
      online:freshOnlineProbe.online,activeTab:freshOnlineProbe.activeTab,
      startupAtFirstRead:freshOnlineProbe.startup
    };
    const onlineTouchViewport={
      width:preflight?.viewport?.width,height:preflight?.viewport?.height,
      menu:preflight?.viewport?.menu,home:preflight?.viewport?.home
    };
    const browserNodeClockOffsetMs=Number(preflight?.browserNodeClockOffsetMs);
    if(!webViewBounds||!Number.isFinite(browserNodeClockOffsetMs)||
       Math.abs(Number(freshOnlineProbe.width)-Number(onlineTouchViewport.width))>2||
       Math.abs(Number(freshOnlineProbe.height)-Number(onlineTouchViewport.height))>2||
       !onlineTouchViewport.menu.visible||!onlineTouchViewport.menu.receivesTouch||
       !onlineTouchViewport.home.visible||!onlineTouchViewport.home.receivesTouch||
       onlineTouchViewport.menu.scrollTop>8||onlineTouchViewport.home.scrollTop>8){
      throw new Error('Fresh online navigation hit targets or preflight viewport changed: '+JSON.stringify({onlineTouchViewport,preflight,webViewBounds}));
    }
    const toNativePoint=target=>{
      const point={
        x:Math.round(webViewBounds.left+target.x*webViewBounds.width/onlineTouchViewport.width),
        y:Math.round(webViewBounds.top+target.y*webViewBounds.height/onlineTouchViewport.height)
      };
      if(point.x<webViewBounds.left||point.x>=webViewBounds.right||point.y<webViewBounds.top||point.y>=webViewBounds.bottom)
        throw new Error('Timed startup touch maps outside the measured WebView: '+JSON.stringify({point,webViewBounds,target,onlineTouchViewport}));
      return point;
    };
    const menuNativePoint=toNativePoint(onlineTouchViewport.menu);
    const homeNativePoint=toNativePoint(onlineTouchViewport.home);
    report.androidDevice.onlineFreshLaunch.timedTouchCalibration={
      webViewBounds,onlineTouchViewport,menuNativePoint,homeNativePoint,browserNodeClockOffsetMs,
      source:'native bounds and device clock measured before fresh process restart'
    };
    const timedPhysicalNavTap=async({offsetMs,point,tab,label})=>{
      const nodeDeadline=mainUiReadyAt+offsetMs-browserNodeClockOffsetMs;
      const delay=nodeDeadline-Date.now();
      if(delay < -250){
        throw new Error(label+' preflight completed after its deadline by '+Math.round(-delay)+'ms; no late touch was sent. '+JSON.stringify({offsetMs,mainUiReadyAt,browserNodeClockOffsetMs,onlineTouchViewport,webViewBounds}));
      }
      if(delay>0)await page.waitForTimeout(delay);
      const sentNodeAt=Date.now();
      adb(['shell','input','tap',String(point.x),String(point.y)]);
      try{
        await page.waitForFunction(tabId=>{
          return document.getElementById(tabId)?.classList.contains('active')===true;
        },'tab-'+tab,{timeout:1800});
      }catch(error){
        const state=await page.evaluate(()=>({
          activeTabs:[...document.querySelectorAll('.tab-section.active[id^="tab-"]')].map(el=>el.id),
          scrollTop:Math.max(document.scrollingElement?.scrollTop||0,document.body?.scrollTop||0,document.documentElement?.scrollTop||0),
          startup:window.__ASEEL_NATIVE_STARTUP_STABILITY__?.getDiagnostics?.()||null
        })).catch(()=>({unavailable:true}));
        await screenshot(page,'online-startup-timed-touch-failure.png').catch(()=>{});
        throw new Error(label+' did not respond within 1800ms after a real ADB touch: '+JSON.stringify({state,error:String(error)}));
      }
      const responseNodeAt=Date.now();
      const browserResponseAt=await page.evaluate(()=>Date.now());
      return {
        sentOffsetMs:sentNodeAt+browserNodeClockOffsetMs-mainUiReadyAt,
        responseOffsetMs:browserResponseAt-mainUiReadyAt,
        responseMs:responseNodeAt-sentNodeAt,nativePoint:point,tab
      };
    };
    // Android 14 exposes its fresh WebView debugging socket later than
    // Android 8. Place the physical tap near the end of the reported 5–7s
    // window so the measured target/clock preflight can complete first.
    // The final acceptance still rejects any sent offset outside 5000–7000ms.
    const firstTimedTap=await timedPhysicalNavTap({
      offsetMs:6900,point:menuNativePoint,tab:'menu',
      label:'Fresh online launch menu touch within the 5–7 second window'
    });
    const secondTimedTap=await timedPhysicalNavTap({
      offsetMs:8500,point:homeNativePoint,tab:'home',
      label:'Fresh online launch home touch at 8–10 seconds'
    });
    // The timed input assertions above must run before waiting for the
    // remaining local bundle checks; they are deliberately outside the
    // 5.5s/8.5s interaction deadlines.
    const completedLocalBoot=await waitForAndroidLocalStartup(45000);
    report.androidDevice.onlineFreshLaunch.bootAfterTimedTouches=completedLocalBoot;
    const firstOnlineTapOffsetMs=firstTimedTap.sentOffsetMs;
    const secondOnlineTapOffsetMs=secondTimedTap.sentOffsetMs;
    report.androidDevice.onlineFreshLaunch.interactions={
      firstOnlineTapOffsetMs,secondOnlineTapOffsetMs,firstTimedTap,secondTimedTap
    };
    // Give the 12-second native quiet-window boundary time to run, then capture
    // the profile and long-task attribution. This does not delay either timed touch.
    const postWindowDeadline=mainUiReadyAt+15500-browserNodeClockOffsetMs;
    const postWindowDelay=postWindowDeadline-Date.now();
    if(postWindowDelay>0)await page.waitForTimeout(postWindowDelay);
    await stopOnlineStartupProfile();
    const postStartup=await page.evaluate(async()=>{
      const probe=await (window.__ASEEL_FRESH_ONLINE_PROBE__||Promise.resolve({reachable:false,kind:'missing-probe'}));
      const startup=window.__ASEEL_NATIVE_STARTUP_STABILITY__?.getDiagnostics?.()||null;
      const observed=window.__ASEEL_ONLINE_STARTUP_LONG_TASKS__||[];
      return {online:navigator.onLine,probe,startup,activeTab:document.querySelector('.tab-section.active[id^="tab-"]')?.id||'',observedLongTasks:observed};
    });
    const startupLongTasks=(postStartup.startup?.longTasks||[]).filter(item=>Number(item?.duration??item)>=1200);
    const observedLongTasks=(postStartup.observedLongTasks||[]).filter(item=>Number(item?.duration??item)>=1200);
    report.androidDevice.onlineFreshLaunch.probe=postStartup;
    report.androidDevice.onlineFreshLaunch.startupLongTasks=startupLongTasks;
    report.androidDevice.onlineFreshLaunch.observedLongTasks=observedLongTasks;
    if(firstOnlineTapOffsetMs<5000||firstOnlineTapOffsetMs>7000||
       secondOnlineTapOffsetMs<7000||secondOnlineTapOffsetMs>10000||
       firstTimedTap.responseMs>1800||secondTimedTap.responseMs>1800||
       !postStartup.online||!postStartup.probe?.reachable||startupLongTasks.length||observedLongTasks.length){
      throw new Error('Fresh online launch did not stay responsive through the 12-second cloud refresh boundary: '+JSON.stringify({
        firstTimedTap,secondTimedTap,startupLongTasks,observedLongTasks,postStartup,
        cpuProfile:report.androidDevice.onlineFreshLaunch.cpuProfile||null
      }));
    }
    await screenshot(page,'online-startup-after-timed-taps.png').catch(()=>{});
    await tap('button[onclick="openSidebar()"]', 'open drawer during connected startup');
    await page.waitForFunction(() => window.document.getElementById('sidebar')?.classList.contains('open') === true, null, { timeout: 5000 });
    const drawer = await page.evaluate(() => ({
      open:document.getElementById('sidebar')?.classList.contains('open') === true,
      header:getComputedStyle(document.getElementById('main-header')).display,
      bottomNav:getComputedStyle(document.querySelector('.bottom-nav')).display,
      drawerZ:getComputedStyle(document.getElementById('sidebar')).zIndex
    }));
    if (!drawer.open || drawer.header !== 'none' || drawer.bottomNav !== 'none' || Number(drawer.drawerZ) < 30000) {
      throw new Error('Drawer must cover the app while top and bottom chrome are hidden: ' + JSON.stringify(drawer));
    }
    await tap('.sidebar-backdrop', 'close drawer backdrop', {x:0.05,y:0.5});
    await page.waitForFunction(() => window.document.getElementById('sidebar')?.classList.contains('open') !== true, null, { timeout: 5000 });

    await page.waitForTimeout(8500);
    await tap('#header-robot-btn', 'open assistant after cloud startup window');
    await waitTab('chat');
    const assistantOpened = await page.evaluate(() => ({
      activeInput:document.activeElement?.id||'',
      closeButton:!!document.getElementById('aseel-chat-close'),
      keyboardShouldStayClosed:document.activeElement?.id!=='bot-input'
    }));
    if (!assistantOpened.closeButton || !assistantOpened.keyboardShouldStayClosed) {
      throw new Error('Assistant opened with an automatic keyboard or without its back control: ' + JSON.stringify(assistantOpened));
    }
    const inputBounds = await page.locator('#bot-input').boundingBox();
    if (!inputBounds || inputBounds.width <= 0 || inputBounds.height <= 0) throw new Error('Assistant message field has no visible bounds.');
    await tap('#bot-input', 'focus assistant message input');
    await page.waitForTimeout(450);
    const composer = await page.evaluate(() => {
      const button = [...document.querySelectorAll('#tab-chat button')].find(x => (x.textContent || '').trim() === 'إرسال');
      const rect = button && button.getBoundingClientRect();
      const input = document.getElementById('bot-input');
      const inputRect = input && input.getBoundingClientRect();
      return {
        button:!!button,
        visible:!!(button && rect && rect.width > 0 && rect.height > 0 &&
          getComputedStyle(button).display !== 'none' && getComputedStyle(button).visibility !== 'hidden'),
        bottom:rect ? Math.round(rect.bottom) : -1,
        inputBottom:inputRect ? Math.round(inputRect.bottom) : -1,
        viewport:window.innerHeight,
        visualViewport:window.visualViewport ? Math.round(window.visualViewport.height) : null,
        focused:document.activeElement?.id==='bot-input',
        closeButton:!!document.getElementById('aseel-chat-close'),
        bottomNav:getComputedStyle(document.querySelector('.bottom-nav')).display,
        header:getComputedStyle(document.getElementById('main-header')).display
      };
    });
    if (!composer.visible || composer.bottom > composer.viewport || composer.inputBottom > composer.viewport ||
        !composer.closeButton || composer.bottomNav !== 'none' || composer.header !== 'none') {
      throw new Error('Assistant input or send button is obscured while the keyboard is open: ' + JSON.stringify(composer));
    }
    await tap('#aseel-chat-close', 'close assistant from its visible back control');
    await waitTab('home');
    await page.evaluate(() => window.switchTab('auth'));
    await waitTab('auth');
    await tap('#btn-mode-register','select customer registration mode');
    await page.waitForTimeout(120);
    const registerMode = await page.evaluate(() => {
      const forgot=document.getElementById('v39-forgot-password-button');
      const confirm=document.getElementById('auth-pass-confirm-wrap');
      return {
        forgotExists:!!forgot,
        forgotDisplay:forgot?getComputedStyle(forgot).display:'missing',
        forgotHidden:forgot?forgot.hidden:true,
        confirmDisplay:confirm?getComputedStyle(confirm).display:'missing',
        confirmHidden:confirm?confirm.classList.contains('hidden'):true
      };
    });
    await tap('#btn-mode-login','return to customer login mode');
    await page.waitForTimeout(120);
    const loginMode = await page.evaluate(() => {
      const forgot=document.getElementById('v39-forgot-password-button');
      const confirm=document.getElementById('auth-pass-confirm-wrap');
      return {
        forgotExists:!!forgot,
        forgotDisplay:forgot?getComputedStyle(forgot).display:'missing',
        forgotHidden:forgot?forgot.hidden:true,
        confirmDisplay:confirm?getComputedStyle(confirm).display:'missing',
        confirmHidden:confirm?confirm.classList.contains('hidden'):true
      };
    });
    const authModes={register:registerMode,login:loginMode};
    await page.evaluate(() => window.switchTab('home'));
    await waitTab('home');
    if (authModes.register.forgotDisplay !== 'none' || !authModes.register.forgotHidden ||
        authModes.register.confirmDisplay === 'none' || authModes.register.confirmHidden ||
        authModes.login.forgotDisplay === 'none' || authModes.login.forgotHidden ||
        authModes.login.confirmDisplay !== 'none' || !authModes.login.confirmHidden) {
      throw new Error('Forgot-password and confirm-password controls are not separated by auth mode: ' + JSON.stringify(authModes));
    }
    const finalState = await page.evaluate(() => ({
      online:navigator.onLine,
      activeHome:document.getElementById('tab-home')?.classList.contains('active') === true,
      longTasks:(window.__ASEEL_ONLINE_STARTUP_LONG_TASKS__ || []).filter(ms => ms >= 1200),
      stability:window.__ASEEL_NATIVE_STARTUP_STABILITY__?.getDiagnostics?.() || null,
      cloud:window.AseelSharedCloudSyncV57?.getState?.() || null
    }));
    if (!finalState.online || !finalState.activeHome || finalState.longTasks.length) {
      throw new Error('Connected startup lost responsiveness or blocked the UI: ' + JSON.stringify(finalState));
    }
    report.androidDevice.onlineStartupResult = finalState;
    return JSON.stringify({
      elapsedWindow:'about 14 seconds',
      composer,
      longTasks:finalState.longTasks,
      startupQuietReleased:finalState.stability?.quiet === false,
      refreshStarted:finalState.stability?.refreshStarted
    });
  });
  if (!onlineStartupStable) throw new Error('Connected startup stability failed; stopping before offline acceptance to preserve a clear diagnosis.');

  const onlineNoTouchStable = await test('Connected Android launch stays alive for 10 seconds without input, then menu, home and Back respond', async () => {
    // Use a second fresh process so no click can accidentally hide a freeze
    // before the requested ten-second connected idle window has elapsed.
    const nativeFrameReset = resetNativeFrameObservation();
    await restartAppForFreshOnlineLaunch(true);
    const pidBefore = String(report.androidDevice.appPid || adb(['shell','pidof',APP_ID]).trim());
    const timerStart = await page.evaluate(() => {
      const startup=window.__ASEEL_NATIVE_STARTUP_STABILITY__?.getDiagnostics?.()||null;
      const readyAt=Number(startup?.mainUiReadyAt||0);
      if(!readyAt)throw new Error('Missing mainUiReadyAt for connected no-input test.');
      let watch=window.__ASEEL_CONNECTED_IDLE_WATCH__||{};
      let monitorReinstalledAfterReady=false;
      // A native first-run cleanup can reload the WebView while the native
      // process stays alive. If that replaced the early monitor, install a
      // fresh one now and require a complete ten-second observation from both
      // this monitor and main UI readiness; never count the missing interval.
      if(!watch.startedAt||!watch.timer){
        monitorReinstalledAfterReady=true;
        watch={
          startedAt:Date.now(),lastBeat:performance.now(),lastFrame:performance.now(),
          ticks:0,frameCount:0,maxTimerGapMs:0,maxFrameGapMs:0,longTasks:[],
          timer:null,rafId:0,observer:null
        };
        watch.timer=setInterval(()=>{
          const now=performance.now(),gap=now-watch.lastBeat;
          watch.lastBeat=now;watch.ticks++;
          watch.maxTimerGapMs=Math.max(watch.maxTimerGapMs,gap);
        },100);
        const frame=now=>{
          const gap=now-watch.lastFrame;watch.lastFrame=now;watch.frameCount++;
          watch.maxFrameGapMs=Math.max(watch.maxFrameGapMs,gap);
          watch.rafId=requestAnimationFrame(frame);
        };
        watch.rafId=requestAnimationFrame(frame);
        try{
          watch.observer=new PerformanceObserver(list=>{
            for(const entry of list.getEntries())watch.longTasks.push({
              duration:Math.round(entry.duration),startTime:Math.round(entry.startTime)
            });
          });
          watch.observer.observe({entryTypes:['longtask']});
        }catch(error){watch.observerError=String(error);}
        window.__ASEEL_CONNECTED_IDLE_WATCH__=watch;
        window.__ASEEL_CONNECTED_IDLE_PROBE__=new Promise(resolve=>{
          const xhr=new XMLHttpRequest();
          xhr.open('GET','https://cvoicturjwrzqnqufjwu.supabase.co/rest/v1/app_settings?select=key&limit=1',true);
          xhr.timeout=5000;
          xhr.onload=()=>resolve({reachable:true,status:xhr.status});
          xhr.onerror=()=>resolve({reachable:false,kind:'network-error'});
          xhr.ontimeout=()=>resolve({reachable:false,kind:'timeout'});
          try{xhr.send();}catch(error){resolve({reachable:false,kind:String(error&&error.message||error)});}
        });
      }
      const startupQuietMs=Math.max(0,Number(startup?.quietWindowMs||12000));
      const postReleaseRefreshWindowMs=10000;
      const watchDeadline=watch.startedAt+10000;
      const refreshDeadline=readyAt+startupQuietMs+postReleaseRefreshWindowMs;
      return {
        readyAt,monitorReinstalledAfterReady,
        elapsedAtWatchStartMs:watch.startedAt-readyAt,
        monitorDurationMs:Date.now()-watch.startedAt,
        startupQuietMs,postReleaseRefreshWindowMs,
        requiredElapsedFromReadyMs:startupQuietMs+postReleaseRefreshWindowMs,
        remainingMs:Math.max(0,Math.max(watchDeadline,refreshDeadline)-Date.now())+100
      };
    });
    if(timerStart.remainingMs>0)await page.waitForTimeout(timerStart.remainingMs);

    const idleAtTenSeconds=await page.evaluate(()=>{
      const w=window.__ASEEL_CONNECTED_IDLE_WATCH__||{};
      const startup=window.__ASEEL_NATIVE_STARTUP_STABILITY__?.getDiagnostics?.()||null;
      return {
        elapsedSinceMainUiReadyMs:startup?.mainUiReadyAt?Date.now()-startup.mainUiReadyAt:0,
        observedMs:Date.now()-(w.startedAt||Date.now()),
        ticks:w.ticks||0,frameCount:w.frameCount||0,
        maxTimerGapMs:Math.round(w.maxTimerGapMs||0),
        maxFrameGapMs:Math.round(w.maxFrameGapMs||0),
        longTasks:(w.longTasks||[]).filter(item=>Number(item.duration)>=1000),
        observerError:w.observerError||'',
        online:navigator.onLine,visibility:document.visibilityState,
        activeTab:document.querySelector('.tab-section.active[id^="tab-"]')?.id||'',
        startup,
        cloud:window.AseelSharedCloudSyncV57?.getState?.()||null,
        renderGuard:window.__ASEEL_NATIVE_RENDER_GUARD__?{
          blocked:{...window.__ASEEL_NATIVE_RENDER_GUARD__.blocked}
        }:null,
        homeCards:document.querySelectorAll('#home-items-grid .product-card').length,
        homeImages:document.querySelectorAll('#home-items-grid img').length,
        deferredHomeRender:window.__ASEEL_NATIVE_HOME_RENDER_DEFERRED__||null,
        renderAB:window.__ASEEL_ANDROID_RENDER_AB__||null
      };
    });
    idleAtTenSeconds.nativeFrameReset=nativeFrameReset;
    idleAtTenSeconds.nativeFrameStats=await captureNativeFrameObservation('online-10-second-idle',pidBefore);
    const pidAfterIdle=adb(['shell','pidof',APP_ID]).trim();
    const probe=await page.evaluate(async()=>{
      try{return await Promise.race([
        window.__ASEEL_CONNECTED_IDLE_PROBE__||Promise.resolve({reachable:false,kind:'missing-probe'}),
        new Promise(resolve=>setTimeout(()=>resolve({reachable:false,kind:'probe-pending-after-2500ms'}),2500))
      ]);}catch(error){return {reachable:false,kind:String(error)};}
    });
    idleAtTenSeconds.pidBefore=pidBefore;
    idleAtTenSeconds.pidAfter=pidAfterIdle;
    idleAtTenSeconds.sameProcess=!!pidBefore&&pidBefore===pidAfterIdle;
    idleAtTenSeconds.networkProbe=probe;
    // Keep compositor/RAF stalls visible in the report, but do not stop before
    // sending the real native taps: timer continuity, long-task evidence and
    // post-idle physical controls are the decisive input-responsiveness checks.
    idleAtTenSeconds.renderFrameGapWarning=idleAtTenSeconds.maxFrameGapMs>1500;
    report.androidDevice.onlineNoTouchIdle=idleAtTenSeconds;
    const requiredElapsedFromReadyMs=Number(timerStart.requiredElapsedFromReadyMs||22000);
    const refreshStillRunning=idleAtTenSeconds.cloud?.refreshInProgress===true;
    const homeGateValid=refreshStillRunning
      ? !!idleAtTenSeconds.deferredHomeRender
      : idleAtTenSeconds.homeCards>0;
    if(idleAtTenSeconds.elapsedSinceMainUiReadyMs<requiredElapsedFromReadyMs||idleAtTenSeconds.observedMs<10000||
       idleAtTenSeconds.ticks<85||idleAtTenSeconds.frameCount<150||
       idleAtTenSeconds.maxTimerGapMs>1500||idleAtTenSeconds.longTasks.length||
       idleAtTenSeconds.online!==true||idleAtTenSeconds.visibility!=='visible'||
       idleAtTenSeconds.activeTab!=='tab-home'||!idleAtTenSeconds.sameProcess||!probe.reachable||
       !idleAtTenSeconds.startup?.refreshStarted||!idleAtTenSeconds.cloud?.refreshAttempts||!homeGateValid){
      throw new Error('Connected app froze or stopped painting during the startup quiet window and first 10 seconds after cloud refresh began: '+JSON.stringify({idleAtTenSeconds,requiredElapsedFromReadyMs,refreshStillRunning,homeGateValid}));
    }

    const cloudSettleStartedAt=Date.now();
    await page.waitForFunction(()=>{
      const state=window.AseelSharedCloudSyncV57?.getState?.()||null;
      return !!state&&Number(state.refreshAttempts||0)>0&&state.refreshInProgress===false;
    },null,{timeout:30000});
    const cloudSettleWaitMs=Date.now()-cloudSettleStartedAt;
    report.androidDevice.onlineCloudSettleWaitMs=cloudSettleWaitMs;

    // No physical input is sent until after the no-input observation and first cloud refresh settle.
    const menuTap=await tap('#bnav-menu','first physical menu touch after 10-second connected idle',
      {x:0.5,y:0.5},{refreshNativeBounds:false,lightweight:true,responseTimeoutMs:2500});
    const menuMs=menuTap.tapResponseMs;
    const menuRenderStarted=Date.now();
    await page.waitForFunction(()=>document.querySelectorAll('#menu-items-grid .product-card').length>0,null,{timeout:4000});
    const menuRenderMs=Date.now()-menuRenderStarted;
    const homeTap=await tap('#bnav-home','home touch after 10-second connected idle',
      {x:0.5,y:0.5},{refreshNativeBounds:false,lightweight:true,responseTimeoutMs:2500});
    const homeMs=homeTap.tapResponseMs;
    const homeRenderStarted=Date.now();
    await page.waitForFunction(()=>document.querySelectorAll('#home-items-grid .product-card').length>0,null,{timeout:4000});
    const homeRenderMs=Date.now()-homeRenderStarted;
    const began=Date.now();
    adb(['shell','input','keyevent','4']);
    await page.waitForFunction(()=>{
      const modal=document.getElementById('exit-app-modal');
      return !!modal&&!modal.classList.contains('hidden')&&getComputedStyle(modal).display!=='none';
    },null,{timeout:5000});
    const backMs=Date.now()-began;
    await screenshot(page,'online-10-second-idle-exit-prompt.png');
    await tap('#exit-app-modal button[onclick="stayInApp()"]','stay in app after connected idle exit prompt');
    await page.waitForFunction(()=>document.getElementById('tab-home')?.classList.contains('active')===true,null,{timeout:4000});

    const readyAt=Number(idleAtTenSeconds.startup?.mainUiReadyAt||timerStart.readyAt);
    const postWindowDelay=readyAt+15500-Date.now();
    if(postWindowDelay>0)await page.waitForTimeout(postWindowDelay);
    await stopOnlineStartupProfile();
    const postWindow=await page.evaluate(()=>{
      const w=window.__ASEEL_CONNECTED_IDLE_WATCH__||{};
      if(w.timer)clearInterval(w.timer);
      if(w.rafId)cancelAnimationFrame(w.rafId);
      w.observer?.disconnect();
      const startup=window.__ASEEL_NATIVE_STARTUP_STABILITY__?.getDiagnostics?.()||null;
      return {
        elapsedSinceMainUiReadyMs:startup?.mainUiReadyAt?Date.now()-startup.mainUiReadyAt:0,
        online:navigator.onLine,
        activeTab:document.querySelector('.tab-section.active[id^="tab-"]')?.id||'',
        longTasks:(w.longTasks||[]).filter(item=>Number(item.duration)>=1000),
        maxTimerGapMs:Math.round(w.maxTimerGapMs||0),
        maxFrameGapMs:Math.round(w.maxFrameGapMs||0),
        startupLongTasks:(startup?.longTasks||[]).filter(item=>Number(item.duration)>=1200),
        refreshStarted:startup?.refreshStarted===true,
        refreshFinishedAt:Number(startup?.refreshFinishedAt||0),
        cloud:window.AseelSharedCloudSyncV57?.getState?.()||null
      };
    });
    const pidAfter=adb(['shell','pidof',APP_ID]).trim();
    postWindow.pidBefore=pidBefore;postWindow.pidAfter=pidAfter;
    postWindow.sameProcess=!!pidBefore&&pidBefore===pidAfter;
    postWindow.renderFrameGapWarning=postWindow.maxFrameGapMs>1500;
    const interactions={menuMs,homeMs,menuRenderMs,homeRenderMs,backPromptMs:backMs,exitPromptVisible:true};
    report.androidDevice.onlineIdleInteractions=interactions;
    report.androidDevice.onlineNoTouchPostWindow=postWindow;
    // When WebView frame production stalls, preserve native graphics and
    // Choreographer evidence after the physical controls have been exercised.
    const frameStallObserved=idleAtTenSeconds.maxFrameGapMs>1500||postWindow.maxFrameGapMs>1500;
    if(frameStallObserved){
      const diagnostics={capturedAt:new Date().toISOString(),idleAtTenSeconds,interactions,postWindow};
      try{
        const gfx=adb(['shell','dumpsys','gfxinfo',APP_ID,'framestats'],{timeout:15000,maxBuffer:16*1024*1024});
        await fs.writeFile(path.join(EVIDENCE,'online-idle-gfxinfo-framestats.txt'),gfx);
        diagnostics.gfxinfo='captured';
      }catch(error){diagnostics.gfxinfoError=String(error);}
      try{
        const systemLogs=adb(['logcat','-d','-v','threadtime','-s','Choreographer:W','OpenGLRenderer:W','EGL_emulation:W','AndroidRuntime:E'],{timeout:15000,maxBuffer:16*1024*1024});
        await fs.writeFile(path.join(EVIDENCE,'online-idle-render-logcat.txt'),systemLogs);
        diagnostics.logcat='captured';
      }catch(error){diagnostics.logcatError=String(error);}
      report.androidDevice.onlineFrameDiagnostics=diagnostics;
    }
    if(!postWindow.online||postWindow.activeTab!=='tab-home'||!postWindow.sameProcess||
       postWindow.longTasks.length||postWindow.startupLongTasks.length||
       postWindow.maxTimerGapMs>1500||idleAtTenSeconds.maxTimerGapMs>1500||
       idleAtTenSeconds.maxFrameGapMs>1500||postWindow.maxFrameGapMs>1500||
       idleAtTenSeconds.nativeFrameStats.nativeFreezeDetected||
       !postWindow.refreshStarted||postWindow.cloud?.refreshInProgress===true||
       menuMs>7000||homeMs>7000||backMs>5000){
      throw new Error('Connected app did not stay responsive through its 10-second idle and cloud refresh: '+JSON.stringify({idleAtTenSeconds,interactions,postWindow}));
    }
    return JSON.stringify({idleAtTenSeconds,interactions,postWindow});
  });
  if(!onlineNoTouchStable)throw new Error('Connected 10-second no-input check failed; stopping before the rest of the suite.');

  await test('Post-login passkey prompt stays non-blocking and Android Back dismisses it', async () => {
    await page.evaluate(() => {
      document.activeElement?.blur();
      window.switchTab?.('home');
      const uid='qa-post-login-passkey';
      localStorage.removeItem('alaseel_v56_passkey_prompt_customer_'+uid);
      document.getElementById('v56-passkey-prompt')?.remove();
    });
    await page.waitForTimeout(250);
    const opened=await page.evaluate(() => {
      const shown=window.v56OfferPasskeyAfterLogin?.('customer',{id:'qa-post-login-passkey',user_metadata:{}})===true;
      const overlay=document.getElementById('v56-passkey-prompt');
      const nav=document.getElementById('bnav-cart');
      const rect=nav?.getBoundingClientRect();
      const hit=rect?document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2):null;
      return {shown,exists:!!overlay,display:overlay?getComputedStyle(overlay).display:'missing',pointerEvents:overlay?getComputedStyle(overlay).pointerEvents:'missing',ariaModal:overlay?.getAttribute('aria-modal')||null,navHit:!!nav&&!!hit&&(hit===nav||nav.contains(hit))};
    });
    if(!opened.shown||!opened.exists||opened.display==='none'||opened.pointerEvents!=='none'||opened.ariaModal!=='false'||!opened.navHit)
      throw new Error('Post-login passkey UI blocks the app or bottom navigation: '+JSON.stringify(opened));
    await tap('#bnav-cart','cart navigation remains tappable with optional passkey prompt visible');
    await waitTab('cart');
    adb(['shell','input','keyevent','4']);
    await page.waitForTimeout(350);
    const after=await page.evaluate(() => ({
      exists:!!document.getElementById('v56-passkey-prompt'),
      activeTabs:[...document.querySelectorAll('.tab-section.active[id^="tab-"]')].map(x=>x.id),
      choice:localStorage.getItem('alaseel_v56_passkey_prompt_customer_qa-post-login-passkey'),
      back:window.AseelAndroidSafeInteractions?.getState?.()||null
    }));
    if(after.exists||!after.activeTabs.includes('tab-cart')||after.choice!=='later')
      throw new Error('Android Back did not dismiss only the optional passkey prompt: '+JSON.stringify(after));
    await tap('#bnav-home','restore home after post-login prompt regression');
    await waitTab('home');
    return JSON.stringify({opened,after});
  });
  enableOfflineModeForTest();
  await page.connection.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0,connectionType:'none'});
  report.androidDevice.webViewNetworkEmulation={method:'CDP Network.emulateNetworkConditions',offline:true};

  async function navigate(tab, label) {
    await tap('#bnav-' + tab, label);
    await waitTab(tab);
    return 'tab-' + tab + ' active';
  }

  await test('Bottom navigation opens menu', () => navigate('menu', 'bottom menu'));
  await screenshot(page, '03-menu.png');
  await test('Bottom navigation returns home', () => navigate('home', 'bottom home'));
  await test('Swipe navigation is limited to the bottom bar and header controls stay clickable', async () => {
    await tap('#bnav-home','set swipe start at home'); await waitTab('home');
    const swipeCountBeforeHeader=await page.evaluate(()=>window.AseelSwipeNavigation?.getState?.()?.navigationCount||0);
    await swipeElementHorizontally('#main-header','left','header swipe must not change page');await page.waitForTimeout(250);
    const headerSwipe=await page.evaluate(()=>({active:document.querySelector('.tab-section.active[id^="tab-"]')?.id||'',swipe:window.AseelSwipeNavigation?.getState?.()||null}));
    if(headerSwipe.active!=='tab-home'||!headerSwipe.swipe?.installed||headerSwipe.swipe.navigationCount!==swipeCountBeforeHeader)
      throw new Error('A gesture in the top bar changed navigation: '+JSON.stringify({swipeCountBeforeHeader,headerSwipe}));
    await tap('#header-login-btn','header login remains tappable after ignored header swipe');await waitTab('auth');
    await tap('#bnav-home','return home after header button tap');await waitTab('home');
    await swipeElementHorizontally('.bottom-nav','left','bottom swipe home to menu'); await waitTab('menu');
    await swipeElementHorizontally('.bottom-nav','left','bottom swipe menu to cart'); await waitTab('cart');
    await swipeElementHorizontally('.bottom-nav','right','bottom swipe cart to menu'); await waitTab('menu');
    await swipeElementHorizontally('.bottom-nav','right','bottom swipe menu to home'); await waitTab('home');
    const state=await page.evaluate(()=>({
      active:[...document.querySelectorAll('.tab-section.active[id^="tab-"]')].map(x=>x.id),
      swipe:window.AseelSwipeNavigation?.getState?.()||null
    }));
    if(state.active.length!==1||state.active[0]!=='tab-home'||!state.swipe?.installed||state.swipe.navigationCount<4)
      throw new Error(JSON.stringify({headerSwipe,state}));
    return JSON.stringify({headerSwipe,state});
  });
  await test('Bottom navigation opens orders', () => navigate('orders', 'bottom orders'));
  await test('Bottom navigation opens account', () => navigate('auth', 'bottom account'));
  await screenshot(page, '04-account.png');

  await test('Header login action opens phone authentication', async () => {
    await tap('#header-login-btn', 'header login');
    await waitTab('auth');
    const controls = await page.evaluate(() => ({
      phone: !!window.document.getElementById('auth-phone'),
      password: !!window.document.getElementById('auth-pass')
    }));
    if (!controls.phone || !controls.password) throw new Error(JSON.stringify(controls));
    return JSON.stringify(controls);
  });

  await test('Sidebar button opens and backdrop closes the drawer from home', async () => {
    await tap('button[onclick="openSidebar()"]', 'open sidebar');
    await page.waitForFunction(() => window.document.getElementById('sidebar')?.classList.contains('open') === true, null, { timeout: 5000 });
    await tap('.sidebar-backdrop', 'close sidebar backdrop', {x:0.05,y:0.5});
    await page.waitForFunction(() => window.document.getElementById('sidebar')?.classList.contains('open') !== true, null, { timeout: 5000 });
    return 'drawer opened and closed through the visible backdrop';
  });

  await test('Assistant button opens and returns through its visible close control', async () => {
    await tap('#header-robot-btn', 'assistant');
    await waitTab('chat');
    const opened=await page.evaluate(()=>{const status=window.document.getElementById('v55-network-status'),statusStyle=status?getComputedStyle(status):null,chat=window.document.getElementById('tab-chat'),chatStyle=chat?getComputedStyle(chat):null;return {chatOpen:chat?.classList.contains('extra20-chat-open')===true,bodyChatMode:window.document.body.classList.contains('extra20-chat-mode'),closeButton:!!window.document.querySelector('#aseel-chat-close'),networkStatusPointerEvents:statusStyle?.pointerEvents||null,networkStatusZIndex:statusStyle?.zIndex||null,chatZIndex:chatStyle?.zIndex||null};});
    if(!opened.chatOpen||!opened.bodyChatMode||!opened.closeButton||
      (opened.networkStatusPointerEvents!==null&&opened.networkStatusPointerEvents!=='none')||
      (opened.networkStatusZIndex!==null&&opened.chatZIndex!==null&&Number(opened.networkStatusZIndex)>=Number(opened.chatZIndex)))
      throw new Error('Assistant or network-toast touch layering is invalid: '+JSON.stringify(opened));
    // The bottom navigation is deliberately hidden while the assistant is full-screen.
    // Return through the explicit close control instead of tapping a hidden nav item.
    await tap('#aseel-chat-close','return from assistant to home');
    await waitTab('home');
    const closed=await page.evaluate(()=>{
      const nav=window.document.getElementById('bnav-home'),rect=nav?.getBoundingClientRect(),style=nav?getComputedStyle(nav):null;
      return {chatOpen:window.document.getElementById('tab-chat')?.classList.contains('extra20-chat-open')===true,
        chatDisplay:getComputedStyle(window.document.getElementById('tab-chat')).display,
        bodyChatMode:window.document.body.classList.contains('extra20-chat-mode'),
        homeNavVisible:!!nav&&style?.display!=='none'&&style?.visibility!=='hidden'&&!!rect&&rect.width>0&&rect.height>0};
    });
    if(closed.chatOpen||closed.bodyChatMode||closed.chatDisplay!=='none'||!closed.homeNavVisible)
      throw new Error('Assistant did not close cleanly and restore home navigation: '+JSON.stringify(closed));
    return 'assistant opened, returned through its close control, and restored home navigation';
  });

  await test('Menu search filters local cached menu items and releases the keyboard', async () => {
    await tapTabFromDifferentState('menu', 'open menu for search');
    await waitTab('menu');
    const search = page.locator('#menu-search-input');
    await search.fill('فلافل');
    await page.waitForTimeout(300);
    const count = await page.locator('#menu-items-grid > *').count();
    if (!count) throw new Error('No local falafel results were rendered');
    await page.evaluate(()=>window.document.getElementById('menu-search-input')?.blur());
    await page.waitForTimeout(300);
    const focus=await page.evaluate(()=>window.document.activeElement?.id||window.document.activeElement?.tagName||'');
    if(focus==='menu-search-input')throw new Error('Search field kept keyboard focus');
    const inputMethod=adb(['shell','dumpsys','input_method']).slice(-12000);
    if(/mInputShown=true|mShowRequested=true|isInputViewShown=true/i.test(inputMethod)) {
      adb(['shell','input','keyevent','4']);
      await page.waitForTimeout(350);
    }
    await tap('#menu-search-submit','submit menu search');const afterButton=await page.locator('#menu-items-grid > *').count();if(!afterButton)throw new Error('Search button did not keep local results visible.');return 'local results=' + count + '; button results=' + afterButton + '; focus released';
  });

  await test('Home card action opens item customization', async () => {
    await tap('#bnav-home', 'return to home');
    await waitTab('home');
    await tap('#home-items-grid button[onclick*="v22ConfigureItem("]', 'open first product customizer');
    await page.waitForFunction(() => {
      const modal = window.document.getElementById('v22-item-modal');
      return !!modal && !modal.classList.contains('hidden');
    }, null, { timeout: 6000 });
    const freeOptions = await page.locator('#v41-item-station-options button, #v41-item-station-options label, #v41-item-station-options input[type="checkbox"], #v41-item-station-options [role="checkbox"], #v41-item-station-options [role="button"]').count();
    if (freeOptions < 1) {
      const liveOptions=await page.evaluate(()=>({html:window.document.getElementById('v41-item-station-options')?.innerHTML||'',text:window.document.getElementById('v41-item-station-options')?.innerText||''}));
      throw new Error('Current free add-on UI has no selectable controls: '+JSON.stringify(liveOptions));
    }
    const modalState=await page.evaluate(()=>{
      const el=window.document.getElementById('v22-item-modal'),r=el?.getBoundingClientRect(),cs=el?getComputedStyle(el):null;
      return {exists:!!el,hidden:el?.classList.contains('hidden')??true,display:cs?.display||'missing',
        rect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null,
        viewport:{width:window.innerWidth,height:window.innerHeight}};
    });
    if(!modalState.exists||modalState.hidden||modalState.display==='none'||!modalState.rect||modalState.rect.width<modalState.viewport.width*.8||modalState.rect.height<modalState.viewport.height*.8)
      throw new Error('Item customizer overlay is not covering the native WebView viewport: '+JSON.stringify(modalState));
    await screenshot(page, '05-item-customizer.png');
    await tap('#v22-item-modal .v56-customizer-heading button[onclick="v22CloseCustomizer()"]','close customizer before navigation and scroll tests');
    await page.waitForFunction(()=>window.document.getElementById('v22-item-modal')?.classList.contains('hidden')===true,null,{timeout:4000});
    return 'free add-on options=' + freeOptions + '; customizer visible in WebView and closed cleanly';
  });

  await test('Android home and menu scroll hide and restore both navigation bars', async () => {
    for (const tab of ['home','menu']) {
      const current=await page.evaluate(name=>window.document.getElementById('tab-'+name)?.classList.contains('active')===true,tab);
      if(!current){await tapTabFromDifferentState(tab,'open '+tab+' for scroll chrome test');await waitTab(tab);}
      const before=await page.evaluate(()=>({scrollY:window.document.scrollingElement?.scrollTop||0}));
      await swipeViewport('up',tab+' scroll upward to hide chrome');
      await page.waitForFunction(()=>window.document.documentElement.classList.contains('aseel-chrome-hidden'),null,{timeout:4000});
      const hidden=await page.evaluate(()=>({hidden:window.document.documentElement.classList.contains('aseel-chrome-hidden'),scrollY:window.document.scrollingElement?.scrollTop||0}));
      if(!hidden.hidden||hidden.scrollY<=before.scrollY)throw new Error('Upward page scroll did not hide both bars on '+tab+': '+JSON.stringify({before,hidden}));
      await swipeViewport('down',tab+' scroll downward to restore chrome');
      await page.waitForFunction(()=>!window.document.documentElement.classList.contains('aseel-chrome-hidden'),null,{timeout:4000});
      const restored=await page.evaluate(()=>window.document.documentElement.classList.contains('aseel-chrome-hidden'));
      if(restored)throw new Error('Downward page scroll did not restore both bars on '+tab);
      // Restore the real page scroller to its top using physical gestures; do not
      // assume documentElement is the active scroller on every WebView version.
      for(let n=0;n<10;n++){
        const top=await page.evaluate(()=>Math.max(window.document.scrollingElement?.scrollTop||0,window.document.body?.scrollTop||0,window.document.documentElement?.scrollTop||0));
        if(top<=8)break;
        await swipeViewport('down',tab+' return physically to page top '+(n+1));
        await page.waitForTimeout(120);
      }
      const atTop=await page.evaluate(()=>Math.max(window.document.scrollingElement?.scrollTop||0,window.document.body?.scrollTop||0,window.document.documentElement?.scrollTop||0)<=8);
      if(!atTop)throw new Error('Physical downward swipes did not return '+tab+' to the top of the page');
      const chromeStillHidden=await page.evaluate(()=>window.document.documentElement.classList.contains('aseel-chrome-hidden'));
      if(chromeStillHidden)throw new Error('Chrome bars remained hidden at the top of '+tab);
    }
    return 'home and menu both hide on upward scroll and restore on downward scroll';
  });

  await test('Free add-on selection and add-to-cart action work', async () => {
    await tapTabFromDifferentState('home','return home to verify approved free add-ons');
    await waitTab('home');
    await tap('#home-items-grid button[onclick*="v22ConfigureItem("]','open customizer for approved free add-ons');
    await page.waitForFunction(()=>{
      const el=window.document.getElementById('v22-item-modal'),r=el?.getBoundingClientRect(),cs=el?getComputedStyle(el):null;
      return !!el&&!el.classList.contains('hidden')&&cs?.display!=='none'&&!!r&&r.width>window.innerWidth*.8&&r.height>window.innerHeight*.8;
    },null,{timeout:6000});
    const optionSelector='#v41-item-station-options button, #v41-item-station-options label, #v41-item-station-options input[type="checkbox"], #v41-item-station-options [role="checkbox"], #v41-item-station-options [role="button"]';
    const buttons=page.locator('#v41-item-station-options button[data-v55-free-option]');
    const optionCount=await buttons.count();
    if(optionCount<2)throw new Error('Approved multi-select free addon list has fewer than two options: '+optionCount);
    await tap('#v41-item-station-options button[data-v55-free-option]:nth-child(1)','select first approved free add-on');
    await tap('#v41-item-station-options button[data-v55-free-option]:nth-child(2)','select second approved free add-on');
    const selectedTwo=await page.evaluate(()=>[...window.document.querySelectorAll('#v41-item-station-options button[data-v55-free-option][aria-pressed="true"]')].map(x=>x.dataset.v55FreeOption));
    if(selectedTwo.length!==2)throw new Error('Multiple free add-ons were not retained together: '+JSON.stringify(selectedTwo));
    await tap('#v41-station-none','clear free add-ons and continue without extras');
    const selectedNone=await page.evaluate(()=>window.document.querySelectorAll('#v41-item-station-options button[data-v55-free-option][aria-pressed="true"]').length);
    if(selectedNone!==0)throw new Error('No-addons choice did not clear all selections: '+selectedNone);
    await tap('#v41-item-station-options button[data-v55-free-option]:nth-child(1)','select one free add-on after clear');
    await tap('#v41-item-station-options button[data-v55-free-option]:nth-child(2)','select another free add-on after clear');
    const selectedFinal=await page.evaluate(()=>window.document.querySelectorAll('#v41-item-station-options button[data-v55-free-option][aria-pressed="true"]').length);
    if(selectedFinal!==2)throw new Error('Multi-select state was lost before commit: '+selectedFinal);
    await tap('#v22-item-modal button[onclick*="v22CommitItem"]', 'commit item to cart');
    await page.waitForFunction(() => window.document.getElementById('cart-badge')?.textContent.trim() === '1', null, { timeout: 6000 });
    return JSON.stringify({approvedOptions:optionCount,selectedTogether:selectedFinal,noneChoiceAvailable:selectedNone===0,cartBadge:'1'});
  });

  await test('Bottom navigation opens cart after adding an item', async () => {
    await tap('#bnav-cart', 'open cart');
    await waitTab('cart');
    const data = await page.evaluate(() => ({
      badge: window.document.getElementById('cart-badge')?.textContent.trim(),
      priorityControls: window.document.querySelectorAll('#tab-cart [data-priority],#tab-cart .priority-btn').length,
      fulfillmentControls: window.document.querySelectorAll('#tab-cart [data-fulfillment],#tab-cart .fulfillment-btn').length,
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
      local: window.document.querySelector('#r7-order-fulfillment-buttons [data-fulfillment="local"]')?.getAttribute('aria-pressed') === 'true',
      urgent: window.document.querySelector('#r7-order-priority-buttons [data-priority="urgent"]')?.getAttribute('aria-pressed') === 'true'
    }));
    if (!data.local || !data.urgent) throw new Error(JSON.stringify(data));
    return JSON.stringify(data);
  });

  await test('Delivery fee amount updates immediately while typing',async()=>{
    await tap('#r7-order-fulfillment-buttons [data-fulfillment="delivery"]','choose delivery for fee');
    await page.evaluate(()=>{const h=Math.min(window.innerHeight||0,window.visualViewport?.height||window.innerHeight||0);window.__ASEEL_QA_VIEWPORT_BASELINE__={height:h,innerHeight:window.innerHeight,visualHeight:window.visualViewport?.height||0};});
    await tap('#r7-order-delivery-fee','focus delivery fee');
    await page.locator('#r7-order-delivery-fee').fill('35');
    await page.waitForFunction(()=>window.document.getElementById('r7-order-delivery-fee-preview-value')?.textContent.trim()==='35',null,{timeout:4000});
    await page.waitForFunction(()=>window.AseelAndroidLayoutIme?.keyboardOpen===true,null,{timeout:4000});
    await page.waitForFunction(()=>{
      const navs=[...document.querySelectorAll('.bottom-nav')];
      return document.documentElement.classList.contains('aseel-keyboard-open') &&
        navs.length>0 && navs.every(nav=>{
          const style=getComputedStyle(nav);
          return style.pointerEvents==='none' && Number(style.opacity)===0;
        });
    },null,{timeout:3000});
    await screenshot(page,'06-delivery-fee-preview.png');
    const value=await page.evaluate(()=>{
      const navs=[...document.querySelectorAll('.bottom-nav')].map(nav=>{
        const style=getComputedStyle(nav);
        return {className:String(nav.className||''),pointerEvents:style.pointerEvents,
          opacity:style.opacity,transform:style.transform,inline:nav.getAttribute('style')||''};
      });
      return {input:document.getElementById('r7-order-delivery-fee')?.value||'',
        preview:document.getElementById('r7-order-delivery-fee-preview-value')?.textContent.trim()||'',
        visible:getComputedStyle(document.getElementById('r7-order-delivery-fee-preview')).display!=='none',
        ime:window.AseelAndroidLayoutIme||null,
        headerHidden:document.documentElement.classList.contains('aseel-keyboard-open')&&
          getComputedStyle(document.getElementById('main-header')).pointerEvents==='none',
        navHidden:navs.length>0&&navs.every(nav=>nav.pointerEvents==='none'&&Number(nav.opacity)===0),
        navs};
    });
    if(value.input!=='35'||value.preview!=='35'||!value.visible||!value.ime?.keyboardOpen||!value.headerHidden||!value.navHidden)
      throw new Error('Keyboard chrome did not move out of the touch viewport: '+JSON.stringify(value));
    return JSON.stringify(value);
  });

  await test('Guest completes a full cash delivery order while offline and it is saved locally',async()=>{
    const start=await page.evaluate(()=>({
      online:navigator.onLine,
      airplane:window.__ASEEL_TEST_NETWORK__?.offline||null,
      orders:JSON.parse(localStorage.getItem('almutamayiz_orders_v13')||'[]').length
    }));
    // Physical airplane mode and the CDP WebView network block were confirmed earlier.
    if(report.androidDevice.networkIsolation?.airplaneMode!=='1'||report.androidDevice.webViewNetworkEmulation?.offline!==true)
      throw new Error('Checkout test is not running under confirmed Android + WebView offline isolation: '+JSON.stringify({start,network:report.androidDevice.networkIsolation,webView:report.androidDevice.webViewNetworkEmulation}));
    await page.evaluate(()=>{
      window.__ASEEL_QA_ALERTS__=[];
      window.alert=message=>window.__ASEEL_QA_ALERTS__.push(String(message));
      window.confirm=()=>true;
      // Pin navigator.onLine to the offline state for application logic as well as the real radio/CDP block.
      window.__ASEEL_QA_ONLINE_DESCRIPTOR__=Object.getOwnPropertyDescriptor(navigator,'onLine')||null;
      Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});
    });
    // The checkout acceptance case is independent of the hours/schedule cases above.
    // Prepare the agreed pre-launch trial state locally: service open, with no cloud dependency.
    const serviceReady=await page.evaluate(()=>{
      localStorage.setItem('alaseel_v47_hours_mode',JSON.stringify('manual'));
      localStorage.setItem('almutamayiz_restaurant_open_status_v40',JSON.stringify('open'));
      localStorage.setItem('alaseel_restaurant_open_status_v40',JSON.stringify('open'));
      window.v47ApplySharedSettings?.();
      const button=document.getElementById('v41-submit-order');
      return {
        available:window.v47IsServiceAvailable?.()===true,
        banner:document.getElementById('v40-restaurant-status')?.textContent?.trim()||'',
        mode:JSON.parse(localStorage.getItem('alaseel_v47_hours_mode')||'null'),
        status:JSON.parse(localStorage.getItem('alaseel_restaurant_open_status_v40')||'null'),
        locked:window.v47PrelaunchOpenLocked?.()===true,
        buttonDisabled:!!button?.disabled,
        buttonText:button?.textContent?.trim()||''
      };
    });
    if(!serviceReady.available||serviceReady.banner!=='مفتوح'||serviceReady.buttonDisabled)
      throw new Error('Checkout precondition failed: service must be open before testing local order save: '+JSON.stringify(serviceReady));
    try{
      await tap('#r7-order-fulfillment-buttons [data-fulfillment="delivery"]','choose delivery for full offline guest order');
      await tap('#r7-order-priority-buttons [data-priority="urgent"]','choose urgent priority for full offline guest order');
      await tap('#aseel-cash-on-delivery','choose cash on delivery for full offline guest order');
      const branch=await page.evaluate(()=>{
        const select=document.getElementById('checkout-branch-v21');
        if(!select)return {exists:false,value:''};
        const option=[...select.options].find(item=>String(item.value||'').trim()&& !/اختر|تحميل|select/i.test(item.textContent||''));
        if(option){select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));}
        return {exists:true,value:select.value||'',options:select.options.length};
      });
      await page.locator('#c-name').fill('زائرة اختبار');
      await page.locator('#c-phone').fill('777123456');
      await page.locator('#c-address').fill('صنعاء - شارع مجاهد - عنوان اختبار محلي');
      await page.locator('#r7-order-delivery-fee').fill('35');
      const phoneFormats=await page.evaluate(()=>({
        national:window.v55NormalizePhoneInput?.('777123456','v55-checkout-country')||'',
        plus:window.v55NormalizePhoneInput?.('+967777123456','v55-checkout-country')||'',
        international00:window.v55NormalizePhoneInput?.('00967777123456','v55-checkout-country')||''
      }));
      const expectedPhone=phoneFormats.national;
      if(!/^967777123456$/.test(expectedPhone)||phoneFormats.plus!==expectedPhone||phoneFormats.international00!==expectedPhone)
        throw new Error('Yemeni phone normalization differs between local, +967 and 00967 formats: '+JSON.stringify(phoneFormats));
      await page.evaluate(()=>{window.updateDeliveryFeePreviewV57?.();});
      const imeBefore=await page.evaluate(()=>{
        const h=Math.min(window.innerHeight||0,window.visualViewport?.height||window.innerHeight||0);
        const base=window.__ASEEL_QA_VIEWPORT_BASELINE__?.height||0;
        return {ime:window.AseelAndroidLayoutIme||null,height:h,baselineHeight:base,
          focused:document.activeElement?.id||document.activeElement?.tagName||''};
      });
      let keyboardBack={attempted:false,activeTabs:[],nativeRouter:null,imeBefore};
      const keyboardActuallyVisible=imeBefore.ime?.keyboardOpen===true||
        (imeBefore.baselineHeight>0&&imeBefore.height<imeBefore.baselineHeight-100);
      if(keyboardActuallyVisible){
        // Send a physical Android Back and judge closure by the real WebView viewport,
        // not stale mShowRequested flags which can remain true during IME teardown.
        keyboardBack.attempted=true;
        adb(['shell','input','keyevent','4']);
        await page.waitForTimeout(900);
        const inputMethodAfter=adb(['shell','dumpsys','input_method']).slice(-12000);
        keyboardBack=await page.evaluate((inputMethodAfter)=>{
          const ime=window.AseelAndroidLayoutIme||null;
          const baseline=window.__ASEEL_QA_VIEWPORT_BASELINE__?.height||ime?.baselineHeight||0;
          const height=Math.min(window.innerHeight||0,window.visualViewport?.height||window.innerHeight||0);
          const router=window.AseelAndroidSafeInteractions?.getState?.()||null;
          const signals=inputMethodAfter.split(String.fromCharCode(10)).filter(line=>line.includes('mInputShown')||line.includes('mShowRequested')||line.includes('isInputViewShown')).slice(-8);
          return {attempted:true,keyboardStillVisible:!!ime?.keyboardOpen||(baseline>0&&height<baseline-80),
            viewport:{height,baseline,innerHeight:window.innerHeight,visualHeight:window.visualViewport?.height||0},
            ime,focus:document.activeElement?.id||document.activeElement?.tagName||'',
            dumpsysSignals:signals,activeTabs:[...document.querySelectorAll('.tab-section.active[id^="tab-"]')].map(x=>x.id),nativeRouter:router};
        },inputMethodAfter);
        if(!keyboardBack.activeTabs.includes('tab-cart')||keyboardBack.keyboardStillVisible)
          throw new Error('Android Back must dismiss the keyboard without leaving checkout: '+JSON.stringify(keyboardBack));
      }
      const submit=await page.evaluate(()=>document.getElementById('v41-submit-order')?'#v41-submit-order':'button[onclick="confirmOrderV21()"]');
      await page.evaluate(()=>{
        const original=window.confirmOrderV21;
        const trace=window.__ASEEL_QA_ORDER_TRACE__={available:typeof original==='function',calls:0,startedAt:null,returned:null,error:null,before:null,after:null};
        const snapshot=()=>({
          orderCount:(()=>{try{return JSON.parse(localStorage.getItem('almutamayiz_orders_v13')||'[]').length}catch(e){return 'parse-error:'+e.message}})(),
          outboxCount:(()=>{try{return JSON.parse(localStorage.getItem('almutamayiz_order_outbox_v41_1')||'[]').length}catch(e){return 'parse-error:'+e.message}})(),
          cartCount:Array.isArray(window.cart)?window.cart.length:null,
          alerts:[...(window.__ASEEL_QA_ALERTS__||[])],
          button:(()=>{const b=document.getElementById('v41-submit-order'),r=b?.getBoundingClientRect();return b?{text:b.textContent,disabled:b.disabled,rect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null}:null})()
        });
        if(typeof original==='function')window.confirmOrderV21=function(...args){
          trace.calls++;trace.startedAt=Date.now();trace.before=snapshot();
          try{
            const result=original.apply(this,args);
            if(result&&typeof result.then==='function')return result.then(value=>{trace.returned=value===null?'null':value===undefined?'undefined':typeof value;trace.after=snapshot();return value;},error=>{trace.error=String(error?.stack||error);trace.after=snapshot();throw error;});
            trace.returned=result===null?'null':result===undefined?'undefined':typeof result;trace.after=snapshot();return result;
          }catch(error){trace.error=String(error?.stack||error);trace.after=snapshot();throw error;}
        };
      });
      await tap(submit,'open order method choices for offline guest order');
      await page.waitForFunction(()=>{
        const modal=document.getElementById('v557-order-method-dialog');
        const button=modal?.querySelector('[data-v557-channel="application"]');
        return !!modal && getComputedStyle(modal).display!=='none' && !!button && !button.disabled;
      },null,{timeout:5000});
      const dialogGeometry=await page.evaluate(()=>{
        const modal=document.getElementById('v557-order-method-dialog');
        if(!modal)return null;
        const rect=modal.getBoundingClientRect(),style=getComputedStyle(modal);
        return {position:style.position,top:style.top,right:style.right,bottom:style.bottom,left:style.left,
          rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height,top:rect.top,bottom:rect.bottom},
          viewport:{width:innerWidth,height:innerHeight,scrollY:scrollY}};
      });
      report.androidDevice.offlineOrderMethodGeometry=dialogGeometry;
      if(!dialogGeometry||dialogGeometry.position!=='fixed'||Math.abs(dialogGeometry.rect.top)>4||
        Math.abs(dialogGeometry.rect.left)>4||dialogGeometry.rect.width<dialogGeometry.viewport.width-8||
        dialogGeometry.rect.height<dialogGeometry.viewport.height-8)
        throw new Error('Order-method dialog is not anchored to the visible WebView viewport: '+JSON.stringify(dialogGeometry));
      const methodChoice=await page.evaluate(()=>{
        const modal=document.getElementById('v557-order-method-dialog');
        const button=modal?.querySelector('[data-v557-channel="application"]');
        return {visible:!!modal&&getComputedStyle(modal).display!=='none',
          applicationAvailable:!!button&&!button.disabled,
          label:button?.textContent?.trim()||''};
      });
      if(!methodChoice.visible||!methodChoice.applicationAvailable)
        throw new Error('Offline checkout did not expose the in-app order-save option: '+JSON.stringify(methodChoice));
      report.androidDevice.offlineOrderMethod=methodChoice;
      await tap('#v557-order-method-dialog [data-v557-channel="application"]','choose in-app save for offline guest order');
      try{
        await page.waitForFunction(phone=>{

          const orders=JSON.parse(localStorage.getItem('almutamayiz_orders_v13')||'[]');
          return orders.some(order=>order.customerName==='زائرة اختبار'&&order.userPhone===phone);
        },expectedPhone,{timeout:10000});
      }catch(error){
        const diagnostic=await page.evaluate((keyboardBack)=>{
          const read=(key)=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch(e){return 'parse-error:'+e.message}};
          const orders=read('almutamayiz_orders_v13'),queue=read('almutamayiz_order_outbox_v41_1'),b=document.getElementById('v41-submit-order'),r=b?.getBoundingClientRect();
          return {trace:window.__ASEEL_QA_ORDER_TRACE__||null,alerts:window.__ASEEL_QA_ALERTS__||[],
            orderCount:Array.isArray(orders)?orders.length:orders,outboxCount:Array.isArray(queue)?queue.length:queue,
            matchingOrders:Array.isArray(orders)?orders.filter(x=>x.customerName==='زائرة اختبار').slice(0,3):[],
            cartCount:Array.isArray(window.cart)?window.cart.length:null,
            button:b?{text:b.textContent,disabled:b.disabled,rect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null}:null,
            activeTabs:[...document.querySelectorAll('.tab-section.active[id^="tab-"]')].map(x=>x.id),
            phone:document.getElementById('c-phone')?.value||'',name:document.getElementById('c-name')?.value||'',
            address:document.getElementById('c-address')?.value||'',branch:document.getElementById('checkout-branch-v21')?.value||'',
            fulfillment:document.getElementById('r7-order-fulfillment')?.value||'',
            fee:document.getElementById('r7-order-delivery-fee')?.value||'',
            priority:document.getElementById('r7-order-priority')?.value||'',
            payment:window.p2CurrentPaymentMethod?.()||'',
            service:{available:window.v47IsServiceAvailable?.()===true,banner:document.getElementById('v40-restaurant-status')?.textContent?.trim()||'',
              mode:localStorage.getItem('alaseel_v47_hours_mode'),status:localStorage.getItem('alaseel_restaurant_open_status_v40'),
              locked:window.v47PrelaunchOpenLocked?.()===true,gateDisabled:!!document.getElementById('v41-submit-order')?.disabled},
            keyboardBack
          };
        },keyboardBack);
        throw new Error('Order was not persisted before timeout; checkout diagnostic='+JSON.stringify(diagnostic)+'; cause='+String(error));
      }
      const saved=await page.evaluate(phone=>{
        const orders=JSON.parse(localStorage.getItem('almutamayiz_orders_v13')||'[]');
        const order=orders.find(item=>item.customerName==='زائرة اختبار'&&item.userPhone===phone);
        const queue=JSON.parse(localStorage.getItem('almutamayiz_order_outbox_v41_1')||'[]');
        return {
          online:navigator.onLine,
          order:order?{
            id:order.id,status:order.status,syncState:order.syncState,
            fulfillmentType:order.fulfillmentType||order.fulfillment_type,
            priority:order.priority,paymentMethod:order.paymentMethod,
            deliveryFee:order.customerDeliveryFee??order.customer_delivery_fee??order.deliveryFee,
            total:order.total,address:order.address,itemsSummary:order.itemsSummary,
            itemCount:Array.isArray(order.items)?order.items.length:0
          }:null,
          queueHasOrder:Array.isArray(queue)&&queue.some(entry=>String(entry.id)===String(order?.id)),
          queueCount:Array.isArray(queue)?queue.length:-1,
          alerts:window.__ASEEL_QA_ALERTS__||[]
        };
      },expectedPhone);
      if(saved.online!==false||!saved.order||saved.order.syncState!=='pending_local'||
        saved.order.fulfillmentType!=='delivery'||saved.order.priority!=='urgent'||
        !/كاش|نقد/.test(saved.order.paymentMethod||'')||Number(saved.order.deliveryFee)!==35||
        !saved.order.address||saved.order.itemCount<1||!saved.order.itemsSummary||
        !saved.queueHasOrder)
        throw new Error('Full offline order was not durably saved with its selected details: '+JSON.stringify({branch,saved}));
      report.androidDevice.offlineGuestOrder={branch,...saved};
      await screenshot(page,'07-offline-guest-order-saved.png');
      return JSON.stringify({branch,...saved});
    }finally{
      await page.evaluate(()=>{
        const descriptor=window.__ASEEL_QA_ONLINE_DESCRIPTOR__;
        try{if(descriptor)Object.defineProperty(navigator,'onLine',descriptor);else delete navigator.onLine;}catch(_){}
        delete window.__ASEEL_QA_ONLINE_DESCRIPTOR__;
      });
    }
  });

  await test('Native Android Back returns from cart to previous tab', async () => {
    // Navigate menu -> cart so the previous tab is deterministic.
    await tapTabFromDifferentState('menu', 'open menu before back test');
    await waitTab('menu');
    await tap('#bnav-cart', 'return to cart before hardware back');
    await waitTab('cart');
    adb(['shell', 'input', 'keyevent', '4']);
    await page.waitForFunction(() => window.document.getElementById('tab-menu')?.classList.contains('active') === true, null, { timeout: 7000 });
    return 'returned to menu after physical Android Back key';
  });

  await test('Native Android Back on home displays an exit confirmation', async () => {
    await tap('#bnav-home', 'home before exit prompt');
    await waitTab('home');
    adb(['shell', 'input', 'keyevent', '4']);
    await page.waitForFunction(() => {
      const modal = window.document.getElementById('exit-app-modal');
      return !!modal && !modal.classList.contains('hidden') && getComputedStyle(modal).display !== 'none';
    }, null, { timeout: 7000 });
    await screenshot(page, '07-exit-confirmation.png');
    await tap('#exit-app-modal button[onclick="stayInApp()"]', 'stay in app');
    await page.waitForFunction(() => window.document.getElementById('tab-home')?.classList.contains('active') === true, null, { timeout: 4000 });
    return 'exit prompt displayed and stay action kept the app open';
  });

  await test('Settings entry opens the current general settings and all sections', async () => {
    if (!(await page.locator('#sidebar').count())) throw new Error('Sidebar missing');
    await tap('button[onclick="openSidebar()"]', 'open sidebar for settings');
    await page.waitForFunction(() => window.document.getElementById('sidebar')?.classList.contains('open') === true, null, { timeout: 5000 });
    const trigger='#v5490-settings-sidebar-button';
    // This control is appended at the very end of the long customer drawer.
    // Scroll the drawer itself (not only the document) to its real end before
    // the physical tap, especially on Android 8's legacy WebView scroller.
    await page.evaluate(() => {
      const drawer=window.document.getElementById('sidebar');
      if (drawer) drawer.scrollTop=drawer.scrollHeight;
    });
    await page.waitForTimeout(180);
    const triggerGeometry=await page.evaluate(() => {
      const drawer=window.document.getElementById('sidebar');
      const target=window.document.getElementById('v5490-settings-sidebar-button');
      const rect=target?.getBoundingClientRect();
      const parent=drawer?.getBoundingClientRect();
      return {drawerScrollTop:drawer?.scrollTop||0,drawerScrollHeight:drawer?.scrollHeight||0,
        drawerClientHeight:drawer?.clientHeight||0,target:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null,
        drawerRect:parent?{top:parent.top,bottom:parent.bottom}:null};
    });
    if (!triggerGeometry.target || triggerGeometry.target.width<=0 || triggerGeometry.target.height<=0)
      throw new Error('Settings button did not acquire visible geometry after scrolling the drawer to its end: '+JSON.stringify(triggerGeometry));
    const triggerRect=triggerGeometry.target;
    if (triggerRect.y<0 || triggerRect.y+triggerRect.height>await page.evaluate(()=>window.innerHeight))
      throw new Error('Settings button remains outside the WebView viewport after drawer scroll: '+JSON.stringify(triggerGeometry));
    if (!(await page.locator(trigger).count())) {
      const controls=await page.evaluate(() => [...document.querySelectorAll('#sidebar button')].map(b=>({id:b.id,text:(b.innerText||'').trim(),onclick:b.getAttribute('onclick')})));
      throw new Error('Settings button is missing from the sidebar: '+JSON.stringify(controls));
    }
    await tap(trigger, 'open settings');
    await page.waitForFunction(() => {
      const overlay=window.document.getElementById('v555-settings-overlay');
      return !!overlay && overlay.classList.contains('open');
    }, null, { timeout: 8000 });
    const sections=['general','permissions','display','privacy','application','help'];
    for (const section of sections) {
      const selector='#v555-settings-overlay .v555-tab[data-page="'+section+'"]';
      if (!(await page.locator(selector).count())) throw new Error('Missing settings section tab: '+section);
      await tap(selector, 'settings section '+section);
      await page.waitForFunction(pageName => {
        const overlay=window.document.getElementById('v555-settings-overlay');
        const active=overlay?.querySelector('.v555-page[data-page-body="'+pageName+'"]');
        return !!overlay?.classList.contains('open') && !!active?.classList.contains('active');
      }, section, { timeout: 5000 });
    }
    const overlayData=await page.evaluate(() => ({
      title:window.document.getElementById('v555-settings-title')?.textContent||'',
      tabs:[...document.querySelectorAll('#v555-settings-overlay .v555-tab')].map(x=>x.dataset.page),
      permissionButtons:window.document.querySelectorAll('#v555-settings-overlay [id^="v555-"][type="button"]').length,
      switchButtons:window.document.querySelectorAll('#v555-settings-overlay .v555-switch').length,
      sections:[...document.querySelectorAll('#v555-settings-overlay .v555-page')].map(x=>({id:x.dataset.pageBody,active:x.classList.contains('active')}))
    }));
    if (overlayData.title!=='إعدادات المتميز الأصيل' ||
        !overlayData.tabs.includes('permissions') ||
        !overlayData.tabs.includes('display') ||
        overlayData.permissionButtons < 2) {
      throw new Error('The current settings surface is incomplete: '+JSON.stringify(overlayData));
    }
    await tap('#v555-close', 'close current settings');
    await page.waitForFunction(() => window.document.getElementById('v555-settings-overlay')?.classList.contains('open') !== true,
      null, { timeout: 5000 });
    return JSON.stringify(overlayData);
  });

  const state = await page.evaluate(() => ({
    activeTab: window.document.querySelector('.tab-section.active[id^="tab-"]')?.id || '',
    longTasks: window.__ASEEL_ANDROID_ACCEPTANCE_LONG_TASKS__ || [],
    appProcessVisible: !!window.document.body,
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
  try { await stopOnlineStartupProfile(); } catch (_) {}
  try {
    if (browser) await browser.close();
  } catch (_) {}
  // Continuous screen recording is intentionally disabled during frame timing tests.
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
    const logcatLines = logcat.split(/\r?\n/);
    // Keep every noteworthy device log for diagnosis, but only fail acceptance
    // for ANR/fatal/input-timeout events attributable to this app or its WebView
    // renderer. Android 14's UIAutomator accessibility process can itself emit
    // "FATAL EXCEPTION: UiAutomation" with a dead Binder descriptor after a
    // hierarchy dump; that is a test-system process, not an app crash.
    report.logcatFindings = logcatLines.filter(line =>
      /ANR in|Input dispatching timed out|FATAL EXCEPTION|chromium.*(?:ERROR|FATAL)/i.test(line)
    ).slice(-150);
    const appRelatedPids = new Set();
    const recordedAppPid = String(report.androidDevice?.appPid || '').trim();
    if (recordedAppPid) appRelatedPids.add(recordedAppPid);
    for (const line of logcatLines) {
      const started = line.match(/Start proc\s+(\d+):([^\s]+)/i);
      if (!started) continue;
      const processName = String(started[2] || '').split('/')[0];
      if (/^(?:com\.almotamayezalaseel\.falafel|com\.google\.android\.webview:sandboxed_process)/i.test(processName))
        appRelatedPids.add(started[1]);
    }
    report.appLogcatFailures = [];
    for (let i = 0; i < logcatLines.length; i++) {
      if (!/ANR in|Input dispatching timed out|FATAL EXCEPTION/i.test(logcatLines[i])) continue;
      const block = logcatLines.slice(i, Math.min(logcatLines.length, i + 36)).join('\n');
      const pid = block.match(/\bPID:\s*(\d+)/i)?.[1] || '';
      const processName = block.match(/\bProcess:\s*([^,\s]+)/i)?.[1] || '';
      const belongsToApp = /com\.almotamayezalaseel\.falafel|com\.google\.android\.webview:sandboxed_process/i.test(block) ||
        (pid && appRelatedPids.has(pid)) ||
        /^(?:com\.almotamayezalaseel\.falafel|com\.google\.android\.webview:sandboxed_process)/i.test(processName);
      if (belongsToApp) report.appLogcatFailures.push({ line:logcatLines[i], pid, processName, context:block.slice(0,5000) });
    }
  } catch (error) {
    report.logcatError = String(error);
  }
  const failedTests = report.tests.filter(test => !test.passed);
  const classifyFailure = test => {
    const detail = String(test.detail || '');
    if (/ReferenceError: (?:window.innerWidth|document) is not defined|android-webview-acceptance\.mjs:\d+/.test(detail) && /ReferenceError/.test(detail))
      return 'الفاحص';
    if (/hit.*v22-item-modal|v22-item-modal.*hit|lingering item customizer/i.test(detail))
      return 'تسلسل الاختبار/تنظيف الحالة';
    if (/nativeWebView|mappingScale|androidX|androidY|touch mapping|coordinate/i.test(detail))
      return 'الإحداثيات/تحويل اللمس';
    if (/no visible touch bounds|Control has no visible touch bounds/.test(detail))
      return 'واجهة التطبيق أو حالة عرض العنصر (يلزم فحص DOM والصورة)';
    return 'التطبيق أو البيئة (بحاجة لمراجعة الدليل التفصيلي)';
  };
  report.summary = {
    total:report.tests.length,
    passed:report.tests.filter(test=>test.passed).length,
    failed:failedTests.length,
    failures:failedTests.map(test=>({name:test.name,category:classifyFailure(test),detail:test.detail})),
    recoveredBetweenTests:report.recoveryActions||[],
    harnessErrors:report.jsErrors||[],
    consoleErrors:report.consoleErrors||[],
    coordinateEvidence:report.touchBoundsDebug ? {
      source:report.touchBoundsDebug.boundsSource,
      nativeWebViewBounds:report.touchBoundsDebug.nativeWebViewBounds||null,
      mappingScaleX:report.touchBoundsDebug.mappingScaleX,
      mappingScaleY:report.touchBoundsDebug.mappingScaleY
    } : null
  };
  await fs.writeFile(path.join(EVIDENCE, 'android-webview-report.json'), JSON.stringify(report, null, 2));
  console.log('Acceptance report: ' + path.join(EVIDENCE, 'android-webview-report.json'));
}

const failed = report.tests.filter(test => !test.passed);
if (failed.length || report.fatal || (report.appLogcatFailures || []).length) {
  console.error('Android WebView acceptance failed: ' + failed.length + ' test(s) failed.');
  process.exitCode = 1;
} else {
  console.log('Android WebView acceptance passed: ' + report.tests.length + ' checks.');
}
