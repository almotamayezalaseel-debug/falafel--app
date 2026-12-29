import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID = path.join(ROOT, 'android');
const JAVA_ROOT = path.join(ANDROID, 'app', 'src', 'main', 'java');
const APP_ID = 'com.almotamayezalaseel.falafel';

async function findMainActivity(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = await findMainActivity(full);
      if (found) return found;
    } else if (entry.isFile() && entry.name === 'MainActivity.java') {
      return full;
    }
  }
  return null;
}

const mainActivityPath = await findMainActivity(JAVA_ROOT);
if (!mainActivityPath) throw new Error('Capacitor did not generate a Java MainActivity.');
const packageDir = path.dirname(mainActivityPath);

const mainLines = [
  'package ' + APP_ID + ';',
  '',
  'import android.content.Context;',
  'import android.content.SharedPreferences;',
  'import android.graphics.Color;',
  'import android.graphics.Rect;',
  'import android.os.Bundle;',
  'import android.os.SystemClock;',
  'import android.view.KeyEvent;',
  'import android.view.View;',
  'import android.view.ViewTreeObserver;',
  'import android.view.WindowManager;',
  'import android.view.inputmethod.InputMethodManager;',
  'import androidx.core.view.WindowCompat;',
  'import androidx.core.view.WindowInsetsControllerCompat;',
  'import com.getcapacitor.BridgeActivity;',
  '',
  'public class MainActivity extends BridgeActivity {',
  '    private static final String PREFS = "alaseel_native_security";',
  '    private static final String KEY_SCREEN_SECURE = "screen_secure_enabled";',
  '    private View imeTrackedRoot;',
  '    private int imeBaselineVisibleHeight = 0;',
  '    private int imeBaselineRootHeight = 0;',
  '    private long lastImeVisibleAtMs = 0L;',
  '    private boolean imeBackKeyConsumed = false;',
  '',
  '    @Override',
  '    protected void onCreate(Bundle savedInstanceState) {',
  '        registerPlugin(ScreenSecurityPlugin.class);',
  '        registerPlugin(ApkUpdaterPlugin.class);',
  '        registerPlugin(AppExitPlugin.class);',
  '        super.onCreate(savedInstanceState);',
  '        installImeVisibilityTracker();',
  '        applyPersistedScreenSecurity();',
  '        configureSystemBars();',
  '    }',
  '',
  '    private void configureSystemBars() {',
  '        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);',
  '        getWindow().setStatusBarColor(Color.parseColor("#0b111c"));',
  '        getWindow().setNavigationBarColor(Color.parseColor("#090e17"));',
  '        if (android.os.Build.VERSION.SDK_INT >= 29) {',
  '            getWindow().setStatusBarContrastEnforced(false);',
  '            getWindow().setNavigationBarContrastEnforced(false);',
  '        }',
  '        WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());',
  '        controller.setAppearanceLightStatusBars(false);',
  '        controller.setAppearanceLightNavigationBars(false);',
  '    }',
  '',
  '    private void installImeVisibilityTracker() {',
  '        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);',
  '        imeTrackedRoot = getWindow().getDecorView().getRootView();',
  '        ViewTreeObserver observer = imeTrackedRoot.getViewTreeObserver();',
  '        if (observer.isAlive()) observer.addOnGlobalLayoutListener(this::updateImeVisibility);',
  '        imeTrackedRoot.post(this::updateImeVisibility);',
  '    }',
  '',
  '    private boolean updateImeVisibility() {',
  '        View rootView = imeTrackedRoot != null ? imeTrackedRoot : getWindow().getDecorView().getRootView();',
  '        Rect visibleFrame = new Rect();',
  '        rootView.getWindowVisibleDisplayFrame(visibleFrame);',
  '        int rootHeight = rootView.getHeight();',
  '        int visibleHeight = visibleFrame.height();',
  '        int threshold = (int) (getResources().getDisplayMetrics().density * 120f);',
  '        if (rootHeight <= 0 || visibleHeight <= 0) return false;',
  '        if (imeBaselineRootHeight <= 0 || imeBaselineVisibleHeight <= 0) {',
  '            imeBaselineRootHeight = rootHeight;',
  '            imeBaselineVisibleHeight = visibleHeight;',
  '            return false;',
  '        }',
  '        boolean resizedForIme = imeBaselineRootHeight - rootHeight > threshold ||',
  '            imeBaselineVisibleHeight - visibleHeight > threshold;',
  '        long now = SystemClock.uptimeMillis();',
  '        if (resizedForIme) {',
  '            lastImeVisibleAtMs = now;',
  '            return true;',
  '        }',
  '        if (lastImeVisibleAtMs == 0L || now - lastImeVisibleAtMs > 1800L) {',
  '            imeBaselineRootHeight = rootHeight;',
  '            imeBaselineVisibleHeight = visibleHeight;',
  '        }',
  '        return false;',
  '    }',
  '',
  '    private boolean hideKeyboardBeforeAppBack() {',
  '        boolean keyboardVisibleNow = updateImeVisibility();',
  '        long now = SystemClock.uptimeMillis();',
  '        boolean keyboardWasJustVisible = lastImeVisibleAtMs > 0L && now - lastImeVisibleAtMs <= 1600L;',
  '        if (!keyboardVisibleNow && !keyboardWasJustVisible) return false;',
  '        View decor = getWindow().getDecorView();',
  '        View rootView = imeTrackedRoot != null ? imeTrackedRoot : decor.getRootView();',
  '        InputMethodManager input = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);',
  '        View focused = getCurrentFocus();',
  '        if (input != null) {',
  '            // Prefer the stable Activity window token; Android 8 may clear editor focus during Back.',
  '            android.os.IBinder windowToken = decor.getWindowToken();',
  '            if (windowToken == null) windowToken = rootView.getWindowToken();',
  '            if (windowToken != null) input.hideSoftInputFromWindow(windowToken, 0);',
  '            if (focused != null && focused.getWindowToken() != null &&',
  '                (windowToken == null || focused.getWindowToken() != windowToken)) {',
  '                input.hideSoftInputFromWindow(focused.getWindowToken(), 0);',
  '            }',
  '        }',
  '        // Keep the recent-visible marker until the layout tracker confirms that the IME closed.',
  '        rootView.postDelayed(() -> {',
  '            if (!updateImeVisibility()) lastImeVisibleAtMs = 0L;',
  '        }, 260L);',
  '        return true;',
  '    }',
  '',
  '    @Override',
  '    public boolean dispatchKeyEvent(KeyEvent event) {',
  '        if (event.getKeyCode() == KeyEvent.KEYCODE_BACK) {',
  '            if (imeBackKeyConsumed) {',
  '                if (event.getAction() == KeyEvent.ACTION_UP) imeBackKeyConsumed = false;',
  '                return true;',
  '            }',
  '            if (event.getAction() == KeyEvent.ACTION_DOWN && !event.isCanceled() && hideKeyboardBeforeAppBack()) {',
  '                imeBackKeyConsumed = true;',
  '                return true;',
  '            }',
  '        }',
  '        return super.dispatchKeyEvent(event);',
  '    }',
  '',
  '    @Override',
  '    public void onBackPressed() {',
  '        // Some Android versions hide the IME before dispatching Back to the Activity.',
  '        if (hideKeyboardBeforeAppBack()) return;',
  '        if (bridge != null) {',
  '            bridge.triggerJSEvent("aseel:android-back", "window");',
  '            return;',
  '        }',
  '        super.onBackPressed();',
  '    }',
  '',
  '    @Override',
  '    public void onResume() {',
  '        super.onResume();',
  '        applyPersistedScreenSecurity();',
  '    }',
  '',
  '    private void applyPersistedScreenSecurity() {',
  '        SharedPreferences prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);',
  '        boolean enabled = prefs.getBoolean(KEY_SCREEN_SECURE, false);',
  '        if (enabled) {',
  '            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);',
  '        } else {',
  '            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);',
  '        }',
  '    }',
  '}',
  ''
];
await fs.writeFile(mainActivityPath, mainLines.join('\n'), 'utf8');

const pluginPath = path.join(packageDir, 'ScreenSecurityPlugin.java');
const pluginTemplatePath = path.join(ROOT, 'native', 'ScreenSecurityPlugin.java.template');
const pluginText = await fs.readFile(pluginTemplatePath, 'utf8');
await fs.writeFile(pluginPath, pluginText.replaceAll('__PACKAGE_NAME__', APP_ID), 'utf8');


const appExitTemplatePath = path.join(ROOT, 'native', 'AppExitPlugin.java.template');
const appExitPath = path.join(packageDir, 'AppExitPlugin.java');
const appExitText = await fs.readFile(appExitTemplatePath, 'utf8');
await fs.writeFile(appExitPath, appExitText.replaceAll('__PACKAGE_NAME__', APP_ID), 'utf8');

const apkUpdaterTemplatePath = path.join(ROOT, 'native', 'ApkUpdaterPlugin.java.template');
const apkUpdaterPath = path.join(packageDir, 'ApkUpdaterPlugin.java');
const apkUpdaterText = await fs.readFile(apkUpdaterTemplatePath, 'utf8');
await fs.writeFile(apkUpdaterPath, apkUpdaterText.replaceAll('__PACKAGE_NAME__', APP_ID), 'utf8');

const manifestPath = path.join(ANDROID, 'app', 'src', 'main', 'AndroidManifest.xml');
let manifest = await fs.readFile(manifestPath, 'utf8');
const installPermission = '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />';
if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
  manifest = manifest.replace(/<application\b/, installPermission + '\n    <application');
}
if (!manifest.includes(APP_ID + '.fileprovider')) {
  const provider = [
    '        <provider',
    '            android:name="androidx.core.content.FileProvider"',
    '            android:authorities="' + APP_ID + '.fileprovider"',
    '            android:exported="false"',
    '            android:grantUriPermissions="true">',
    '            <meta-data',
    '                android:name="android.support.FILE_PROVIDER_PATHS"',
    '                android:resource="@xml/apk_file_paths" />',
    '        </provider>'
  ].join('\n');
  manifest = manifest.replace('</application>', provider + '\n    </application>');
}
await fs.writeFile(manifestPath, manifest, 'utf8');

const xmlDir = path.join(ANDROID, 'app', 'src', 'main', 'res', 'xml');
await fs.mkdir(xmlDir, { recursive: true });
const pathsXml = '<?xml version="1.0" encoding="utf-8"?>\n' +
  '<paths xmlns:android="http://schemas.android.com/apk/res/android">\n' +
  '    <external-files-path name="apk_downloads" path="Download/" />\n' +
  '</paths>\n';
await fs.writeFile(path.join(xmlDir, 'apk_file_paths.xml'), pathsXml, 'utf8');

const gradlePath = path.join(ANDROID, 'app', 'build.gradle');
let gradle = await fs.readFile(gradlePath, 'utf8');
if (!gradle.includes('ANDROID_KEYSTORE_PATH')) {
  gradle = gradle.replace(
    /    buildTypes\s*\{/,
    '    signingConfigs {\n' +
    '        release {\n' +
    '            def releaseKeystorePath = System.getenv("ANDROID_KEYSTORE_PATH")\n' +
    '            if (releaseKeystorePath) {\n' +
    '                storeFile file(releaseKeystorePath)\n' +
    '                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")\n' +
    '                keyAlias System.getenv("ANDROID_KEY_ALIAS")\n' +
    '                keyPassword System.getenv("ANDROID_KEY_PASSWORD")\n' +
    '            }\n' +
    '        }\n' +
    '    }\n\n' +
    '    buildTypes {'
  );
  const buildTypesIndex = gradle.indexOf('    buildTypes {');
  const releaseIndex = buildTypesIndex >= 0 ? gradle.indexOf('        release {', buildTypesIndex) : -1;
  if (releaseIndex < 0) throw new Error('Could not locate release build type in generated Gradle file.');
  const releaseOpen = '        release {';
  gradle = gradle.slice(0, releaseIndex) + releaseOpen + '\n            if (System.getenv("ANDROID_KEYSTORE_PATH")) {\n                signingConfig signingConfigs.release\n            }' + gradle.slice(releaseIndex + releaseOpen.length);
  await fs.writeFile(gradlePath, gradle, 'utf8');
}

const stringsPath = path.join(ANDROID, 'app', 'src', 'main', 'res', 'values', 'strings.xml');
let strings = await fs.readFile(stringsPath, 'utf8');
strings = strings.replace(/<string name="app_name">[^<]*<\/string>/, '<string name="app_name">‏المتميز الأصيل للفلافل‏</string>');
strings = strings.replace(/<string name="title_activity_main">[^<]*<\/string>/, '<string name="title_activity_main">‏المتميز الأصيل للفلافل‏</string>');
await fs.writeFile(stringsPath, strings, 'utf8');

const res = path.join(ANDROID, 'app', 'src', 'main', 'res');
const iconSource = path.join(ROOT, 'icon-512.png');
for (const density of ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi']) {
  const dest = path.join(res, density);
  await fs.mkdir(dest, { recursive: true });
  for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
    await fs.copyFile(iconSource, path.join(dest, name));
  }
}

console.log(JSON.stringify({
  appId: APP_ID,
  mainActivity: path.relative(ROOT, mainActivityPath),
  nativePlugin: path.relative(ROOT, pluginPath),
  apkUpdaterPlugin: path.relative(ROOT, apkUpdaterPath),
  appExitPlugin: path.relative(ROOT, appExitPath),
  screenSecurityDefault: 'OFF',
  stableSigningSupport: true
}, null, 2));

// Keep the complete Arabic/English brand logo inside Android's adaptive-icon safe zone.
const aseelAdaptiveResDir = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const aseelAdaptiveDir = path.join(aseelAdaptiveResDir, 'mipmap-anydpi-v26');
await fs.mkdir(aseelAdaptiveDir, { recursive: true });
const adaptiveIconXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>`;
let adaptiveIconCount = 0;
for (const iconName of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
  const iconPath = path.join(aseelAdaptiveDir, iconName);
  await fs.writeFile(iconPath, adaptiveIconXml, 'utf8');
  adaptiveIconCount += 1;
}
if (adaptiveIconCount !== 2) throw new Error('Both adaptive launcher icons must use the full-size foreground.');
console.log('Adaptive launcher icons use the full-size foreground; the extra 16dp inset has been removed.');

// Capacitor 9 supports Android 8.0 (API 26) and newer; keep this minimum explicit.
const aseelVariablesGradle = path.join(ROOT, 'android', 'variables.gradle');
let aseelGradleVars = await fs.readFile(aseelVariablesGradle, 'utf8');
if (!/minSdkVersion\s*=\s*\d+/.test(aseelGradleVars)) {
  throw new Error('Android minimum SDK declaration not found in variables.gradle');
}
aseelGradleVars = aseelGradleVars.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 26');
await fs.writeFile(aseelVariablesGradle, aseelGradleVars, 'utf8');
console.log('Android minimum SDK pinned to API 26 (Android 8.0+).');
