import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID = path.join(ROOT, 'android');
const JAVA_ROOT = path.join(ANDROID, 'app', 'src', 'main', 'java');
const APP_ID = 'com.almotamayezalaseel.falafel';

async function findFile(dir, filename) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = await findFile(full, filename);
      if (found) return found;
    } else if (entry.isFile() && entry.name === filename) return full;
  }
  return null;
}

const mainActivityPath = await findFile(JAVA_ROOT, 'MainActivity.java');
if (!mainActivityPath) throw new Error('Capacitor did not generate MainActivity.java.');
const packageDir = path.dirname(mainActivityPath);

const mainActivity = [
  'package ' + APP_ID + ';',
  '',
  'import android.content.Context;',
  'import android.content.SharedPreferences;',
  'import android.os.Bundle;',
  'import android.view.WindowManager;',
  'import androidx.activity.EdgeToEdge;',
  'import com.getcapacitor.BridgeActivity;',
  '',
  'public class MainActivity extends BridgeActivity {',
  '    private static final String PREFS = "alaseel_native_security";',
  '    private static final String KEY_SCREEN_SECURE = "screen_secure_enabled";',
  '',
  '    @Override',
  '    protected void onCreate(Bundle savedInstanceState) {',
  '        registerPlugin(ScreenSecurityPlugin.class);',
  '        registerPlugin(ApkUpdaterPlugin.class);',
  '        super.onCreate(savedInstanceState);',
  '        applyPersistedScreenSecurity();',
  '        EdgeToEdge.enable(this);',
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
  '        if (enabled) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);',
  '        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);',
  '    }',
  '}',
  ''
].join('\n');
await fs.writeFile(mainActivityPath, mainActivity, 'utf8');

for (const [templateName, outputName] of [
  ['ScreenSecurityPlugin.java.template', 'ScreenSecurityPlugin.java'],
  ['ApkUpdaterPlugin.java.template', 'ApkUpdaterPlugin.java']
]) {
  const template = await fs.readFile(path.join(ROOT, 'native', templateName), 'utf8');
  await fs.writeFile(path.join(packageDir, outputName), template.replaceAll('__PACKAGE_NAME__', APP_ID), 'utf8');
}

const manifestPath = path.join(ANDROID, 'app', 'src', 'main', 'AndroidManifest.xml');
let manifest = await fs.readFile(manifestPath, 'utf8');
if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
  manifest = manifest.replace(/<manifest([^>]*)>/, '<manifest$1>\n    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />');
}
await fs.writeFile(manifestPath, manifest, 'utf8');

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
  if (releaseIndex < 0) throw new Error('Could not locate release build type.');
  const releaseOpen = '        release {';
  gradle = gradle.slice(0, releaseIndex) + releaseOpen + '\n            if (System.getenv("ANDROID_KEYSTORE_PATH")) {\n                signingConfig signingConfigs.release\n            }' + gradle.slice(releaseIndex + releaseOpen.length);
  await fs.writeFile(gradlePath, gradle, 'utf8');
}

const stringsPath = path.join(ANDROID, 'app', 'src', 'main', 'res', 'values', 'strings.xml');
let strings = await fs.readFile(stringsPath, 'utf8');
strings = strings.replace(/<string name="app_name">[^<]*<\/string>/, '<string name="app_name">المتميز الأصيل</string>');
strings = strings.replace(/<string name="title_activity_main">[^<]*<\/string>/, '<string name="title_activity_main">المتميز الأصيل</string>');
await fs.writeFile(stringsPath, strings, 'utf8');

// Use the owner's compact supplied 192px launcher logo; Android scales it for each mipmap density.
const iconSource = path.join(ROOT, 'icon-192.png');
const res = path.join(ANDROID, 'app', 'src', 'main', 'res');
for (const density of ['mipmap-mdpi','mipmap-hdpi','mipmap-xhdpi','mipmap-xxhdpi','mipmap-xxxhdpi']) {
  const target = path.join(res, density);
  await fs.mkdir(target, { recursive: true });
  for (const name of ['ic_launcher.png','ic_launcher_round.png','ic_launcher_foreground.png']) {
    await fs.copyFile(iconSource, path.join(target, name));
  }
}

console.log(JSON.stringify({
  appId: APP_ID,
  mainActivity: path.relative(ROOT, mainActivityPath),
  registeredPlugins: ['ScreenSecurity','ApkUpdater'],
  requestInstallPackagesPermission: true,
  screenSecurityDefault: 'OFF',
  signing: 'stable-keystore-from-GitHub-Actions-secrets'
}, null, 2));
