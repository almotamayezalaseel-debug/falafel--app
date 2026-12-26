(function () {
  'use strict';

  const OWNER = 'almotamayezalaseel-debug';
  const REPO = 'falafel--app';
  const RELEASE_API = `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`;
  const RELEASE_PAGE = `https://github.com/${OWNER}/${REPO}/releases/latest`;
  const APP_VERSION = '55.13.0';
  const DISMISSED_PREFIX = 'aseel_android_update_dismissed_';
  const $ = (id) => document.getElementById(id);
  const state = { plugin: null, release: null, isNativeAndroid: false, checking: false, installing: false, installPermissionPending: false };

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const safeText = (value, fallback = '') => String(value ?? fallback).slice(0, 1800);

  function getPlugin() {
    try {
      const cap = window.Capacitor;
      if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform() || cap.getPlatform?.() !== 'android') return null;
      state.isNativeAndroid = true;
      return cap.registerPlugin('ApkUpdater');
    } catch (error) {
      console.warn('[AseelUpdater] Native plugin unavailable.', error);
      return null;
    }
  }

  function addStyles() {
    if ($('aseel-android-updater-style')) return;
    const style = document.createElement('style');
    style.id = 'aseel-android-updater-style';
    style.textContent = `
      #aseel-android-update-modal{position:fixed;inset:0;z-index:2147483000;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.84);direction:rtl;pointer-events:auto}
      #aseel-android-update-modal .aseel-update-card{width:min(100%,440px);max-height:88dvh;overflow:auto;background:#101827;color:#f8fafc;border:2px solid #d4af37;border-radius:20px;padding:20px;box-shadow:0 20px 80px #000c;text-align:right}
      #aseel-android-update-modal h3{color:#f5d76e;font-size:19px;font-weight:1000;margin:0 0 9px}
      #aseel-android-update-modal p{font-size:13px;line-height:1.9;color:#dbeafe;margin:8px 0}
      #aseel-android-update-modal .aseel-update-meta{color:#fbbf24;font-weight:900}
      #aseel-android-update-modal .aseel-update-actions{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:16px}
      #aseel-android-update-modal button{min-height:46px;border-radius:12px;padding:10px;font-weight:900;border:1px solid #64748b}
      #aseel-android-update-now{background:#d4af37;color:#111827;border-color:#f8d878!important}
      #aseel-android-update-later{background:#263449;color:#fff}
      #aseel-android-update-now:disabled{opacity:.55}
      #aseel-android-update-progress{font-size:12px;color:#86efac;min-height:22px;margin-top:10px}
      #aseel-android-update-settings-status{font-size:12px;line-height:1.8;color:#cbd5e1;margin-top:9px;text-align:center}
      #v45-settings-overlay #aseel-check-updates-button{width:100%;min-height:46px;margin-top:8px;border-radius:12px;background:#d4af37;color:#111827;border:1px solid #f8d878;font-weight:900;padding:10px}
    `;
    document.head.appendChild(style);
  }

  function ensureModal() {
    let modal = $('aseel-android-update-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'aseel-android-update-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'aseel-android-update-title');
    modal.innerHTML = `
      <section class="aseel-update-card">
        <h3 id="aseel-android-update-title">يوجد تحديث جديد</h3>
        <p id="aseel-android-update-description">يتوفر إصدار أحدث من تطبيق المتميز الأصيل.</p>
        <p class="aseel-update-meta" id="aseel-android-update-version"></p>
        <p id="aseel-android-update-notes"></p>
        <div id="aseel-android-update-progress" role="status" aria-live="polite"></div>
        <div class="aseel-update-actions">
          <button id="aseel-android-update-now" type="button">تحديث الآن</button>
          <button id="aseel-android-update-later" type="button">ليس الآن</button>
        </div>
      </section>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (event) => { if (event.target === modal && !state.installing) closeModal(); });
    $('aseel-android-update-later').addEventListener('click', closeModal);
    $('aseel-android-update-now').addEventListener('click', startUpdate);
    return modal;
  }

  function closeModal() {
    const modal = $('aseel-android-update-modal');
    if (modal) modal.style.display = 'none';
    if (state.release?.tag_name) {
      try { sessionStorage.setItem(DISMISSED_PREFIX + state.release.tag_name, '1'); } catch (_) {}
    }
  }

  function showUpdate(release, manual) {
    state.release = release;
    const modal = ensureModal();
    $('aseel-android-update-title').textContent = 'يوجد تحديث جديد';
    $('aseel-android-update-description').textContent = 'يتوفر إصدار أحدث من تطبيق المتميز الأصيل. سيتم تنزيل ملف التحديث ثم يعرض Android شاشة تأكيد التثبيت.';
    $('aseel-android-update-version').textContent = 'الإصدار المتاح: ' + safeText(release.name || release.tag_name);
    $('aseel-android-update-notes').textContent = safeText(release.body || 'يتضمن هذا التحديث تحسينات وإصلاحات للتطبيق.');
    $('aseel-android-update-progress').textContent = '';
    $('aseel-android-update-now').style.display = 'inline-block';
    $('aseel-android-update-now').textContent = 'تحديث الآن';
    $('aseel-android-update-now').disabled = false;
    $('aseel-android-update-later').disabled = false;
    $('aseel-android-update-later').textContent = 'ليس الآن';
    modal.style.display = 'flex';
    modal.style.pointerEvents = 'auto';
    if (!manual && release.tag_name) {
      try { if (sessionStorage.getItem(DISMISSED_PREFIX + release.tag_name) === '1') modal.style.display = 'none'; } catch (_) {}
    }
  }

  function versionFromTag(tag) {
    const match = String(tag || '').match(/^android-v(\d+)$/i);
    return match ? Number(match[1]) : null;
  }

  async function fetchLatestRelease() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    try {
      const response = await fetch(RELEASE_API, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        signal: controller.signal
      });
      if (!response.ok) throw new Error(response.status === 404 ? 'لا يوجد إصدار Android مستقر منشور بعد.' : 'تعذر فحص GitHub (HTTP ' + response.status + ').');
      const release = await response.json();
      if (release.draft || release.prerelease) throw new Error('لا يوجد إصدار مستقر متاح للتحديث حالياً.');
      const versionCode = versionFromTag(release.tag_name);
      const asset = (release.assets || []).find((item) => item.name === 'Almotamayez-Alaseel-release.apk' && item.browser_download_url);
      if (!versionCode || !asset) throw new Error('الإصدار المنشور لا يحتوي ملف APK صالحاً للتحديث.');
      return { ...release, versionCode, apkUrl: asset.browser_download_url };
    } finally {
      clearTimeout(timer);
    }
  }

  function setSettingsStatus(message, success = false) {
    const el = $('aseel-android-update-settings-status');
    if (!el) return;
    el.textContent = message;
    el.style.color = success ? '#86efac' : '#cbd5e1';
  }

  async function checkUpdates(manual = false) {
    if (state.checking) return;
    state.checking = true;
    const button = $('aseel-check-updates-button');
    if (button) { button.disabled = true; button.textContent = 'جارٍ البحث عن تحديثات…'; }
    if (!state.isNativeAndroid || !state.plugin) {
      setSettingsStatus('تحديث APK متاح من تطبيق Android الأصلي. فتح صفحة الإصدارات…');
      if (manual) window.open(RELEASE_PAGE, '_blank', 'noopener');
      if (button) { button.disabled = false; button.textContent = 'البحث عن تحديثات'; }
      state.checking = false;
      return;
    }

    try {
      const local = await state.plugin.getAppInfo();
      const latest = await fetchLatestRelease();
      if (latest.versionCode <= Number(local.versionCode || 0)) {
        setSettingsStatus('أنت تستخدم أحدث إصدار (' + safeText(local.versionName || local.versionCode) + ').', true);
        if (manual) {
          const modal = ensureModal();
          $('aseel-android-update-title').textContent = 'التطبيق محدّث';
          $('aseel-android-update-description').textContent = 'هذا الجهاز يستخدم أحدث إصدار متاح حالياً.';
          $('aseel-android-update-version').textContent = 'الإصدار الحالي: ' + safeText(local.versionName || local.versionCode);
          $('aseel-android-update-notes').textContent = '';
          $('aseel-android-update-progress').textContent = '';
          $('aseel-android-update-now').style.display = 'none';
          $('aseel-android-update-later').textContent = 'إغلاق';
          modal.style.display = 'flex';
        }
      } else {
        setSettingsStatus('يوجد تحديث جديد: ' + latest.name + '.');
        showUpdate(latest, manual);
      }
    } catch (error) {
      const message = safeText(error?.message || 'تعذر الاتصال بخدمة التحديثات.');
      setSettingsStatus(message);
      if (manual) {
        const modal = ensureModal();
        $('aseel-android-update-title').textContent = 'تعذر فحص التحديثات';
        $('aseel-android-update-description').textContent = message;
        $('aseel-android-update-version').textContent = '';
        $('aseel-android-update-notes').textContent = 'تحقق من اتصال الإنترنت ثم أعد البحث.';
        $('aseel-android-update-progress').textContent = '';
        $('aseel-android-update-now').style.display = 'none';
        $('aseel-android-update-later').textContent = 'إغلاق';
        modal.style.display = 'flex';
      } else {
        console.warn('[AseelUpdater] Automatic check failed:', error);
      }
    } finally {
      if (button) { button.disabled = false; button.textContent = 'البحث عن تحديثات'; }
      state.checking = false;
    }
  }

  async function startUpdate() {
    if (state.installing || !state.release || !state.plugin) return;
    const now = $('aseel-android-update-now');
    const later = $('aseel-android-update-later');
    const progress = $('aseel-android-update-progress');
    state.installing = true;
    now.disabled = true;
    later.disabled = true;
    now.textContent = 'جارٍ تجهيز التحديث…';
    progress.textContent = 'جارٍ تنزيل التحديث من GitHub Releases. لا تغلق التطبيق أثناء التنزيل.';
    try {
      if (!state.installPermissionPending) {
        const queued = await state.plugin.downloadApk({ url: state.release.apkUrl, fileName: 'alaseel-update.apk' });
        if (!queued?.queued) throw new Error('لم يبدأ تنزيل ملف التحديث.');
        let completed = false;
        for (let attempt = 0; attempt < 240; attempt += 1) {
          await wait(1000);
          const status = await state.plugin.getDownloadStatus();
          if (status.status === 'success') { completed = true; break; }
          if (status.status === 'failed') throw new Error(status.message || 'فشل تنزيل ملف التحديث.');
          if (status.progress >= 0) progress.textContent = 'جارٍ التنزيل… ' + status.progress + '%';
        }
        if (!completed) throw new Error('استغرق التنزيل وقتاً أطول من المتوقع. يمكنك المحاولة مرة أخرى.');
      }
      progress.textContent = 'اكتمل التنزيل. جارٍ فتح شاشة تثبيت Android…';
      now.textContent = 'فتح التثبيت…';
      const result = await state.plugin.installDownloaded();
      if (result?.needsPermission) {
        state.installPermissionPending = true;
        progress.textContent = 'افتح إعداد «السماح بتثبيت تطبيقات من هذا المصدر» وفعّله، ثم ارجع واضغط متابعة التثبيت. لن تُحذف بيانات التطبيق.';
        now.textContent = 'متابعة التثبيت';
        now.disabled = false;
        later.disabled = false;
        return;
      }
      state.installPermissionPending = false;
      if (result?.launched) {
        progress.textContent = 'تم فتح مثبت Android. راجع اسم التطبيق واضغط «تثبيت» لإكمال التحديث فوق النسخة الحالية.';
        now.textContent = 'تم فتح المثبّت';
      } else {
        throw new Error('لم يؤكد Android فتح ملف التثبيت.');
      }
    } catch (error) {
      progress.textContent = safeText(error?.message || 'تعذر تثبيت التحديث.');
      now.textContent = state.installPermissionPending ? 'متابعة التثبيت' : 'إعادة المحاولة';
      now.disabled = false;
      later.disabled = false;
    } finally {
      state.installing = false;
      if (now.textContent === 'تم فتح المثبّت') {
        now.disabled = true;
        later.disabled = false;
      }
    }
  }

  function installSettingsSection() {
    const host = $('v45-settings-body');
    const nav = $('v46-settings-nav');
    if (!host || !nav) return;
    if (!nav.querySelector('[data-v46-settings-jump="updates"]')) {
      const navButton = document.createElement('button');
      navButton.type = 'button';
      navButton.className = 'v46-settings-tab';
      navButton.dataset.v46SettingsJump = 'updates';
      navButton.textContent = 'تحديثات التطبيق';
      navButton.addEventListener('click', () => {
        $('v46-settings-updates')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        nav.querySelectorAll('.v46-settings-tab').forEach((item) => item.classList.toggle('active', item === navButton));
      });
      nav.appendChild(navButton);
    }
    if (!$('v46-settings-updates')) {
      const section = document.createElement('section');
      section.id = 'v46-settings-updates';
      section.className = 'v46-settings-section';
      section.innerHTML = '<h3>تحديثات التطبيق</h3><p class="v45-note">يفحص التطبيق إصدارات Android المنشورة في GitHub Releases. عند توفر تحديث، يمكنك تنزيله ثم تأكيد تثبيته من شاشة Android، مع المحافظة على بيانات التطبيق عند توافق التوقيع والإصدار.</p><button class="v45-btn v45-primary" id="aseel-check-updates-button" type="button">البحث عن تحديثات</button><p id="aseel-android-update-settings-status" aria-live="polite" class="v45-note">مصدر تحديثات APK: GitHub Releases.</p>';
      const appearance = $('v46-settings-appearance');
      if (appearance?.nextSibling) host.insertBefore(section, appearance.nextSibling);
      else host.appendChild(section);
      $('aseel-check-updates-button').addEventListener('click', () => checkUpdates(true));
    }
  }

  function startupGateVisible() {
    const visible = (element) => !!(element && !element.hidden && !element.classList.contains('hidden') &&
      getComputedStyle(element).display !== 'none' && getComputedStyle(element).visibility !== 'hidden');
    return visible($('privacy-policy-modal')) || visible($('v39-first-screen')) || visible($('aseel-v56-startup-splash'));
  }

  function boot() {
    addStyles();
    state.plugin = getPlugin();
    installSettingsSection();
    if (window.MutationObserver && document.body) {
      const observer = new MutationObserver(() => installSettingsSection());
      observer.observe(document.body, { childList: true, subtree: true });
    }
    let scheduled = false;
    const runAfterMainUi = () => {
      if (scheduled) return;
      scheduled = true;
      if (state.isNativeAndroid) {
        window.addEventListener('aseel:native-startup-idle', () => {
          setTimeout(() => checkUpdates(false), 15000);
        }, { once: true });
        return;
      }
      setTimeout(() => checkUpdates(false), 1200);
    };
    window.addEventListener('aseel:main-ui-ready', runAfterMainUi, { once: true });
    // Some startup coordinators dispatch main-ui-ready earlier in DOMContentLoaded,
    // before this deferred script registers. Recover only after the consent layer is gone.
    setTimeout(() => { if (!startupGateVisible()) runAfterMainUi(); }, 1800);
  }

  window.AseelAndroidUpdater = {
    check: () => checkUpdates(true),
    available: () => state.isNativeAndroid && !!state.plugin,
    version: APP_VERSION
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
