/* Release 55.7 compatibility bridge: all legacy settings links open the current settings UI.
 * Scroll behavior is consolidated in APP_RELEASE_55_7_OWNER_GUIDE_ORDER_FLOW.js.
 */
(function (root, doc) {
  'use strict';
  if (!root || !doc || root.__ASEEL_55_6_COMPAT_RUNTIME__) return;
  root.__ASEEL_55_6_COMPAT_RUNTIME__ = true;
  const $ = id => doc.getElementById(id);
  const modernSettingsOpener = typeof root.v555OpenSettings === 'function' ? root.v555OpenSettings : null;
  function openUnifiedSettings() {
    if (typeof root.v555OpenSettings === 'function') {
      root.v555OpenSettings();
      return true;
    }
    if (modernSettingsOpener) {
      modernSettingsOpener();
      return true;
    }
    const legacy = $('v45-settings-overlay');
    if (legacy) {
      legacy.style.display = 'flex';
      try { root.renderSettings?.(); } catch (_) {}
      return true;
    }
    console.error('[55.7] Settings screen is unavailable: no settings runtime was loaded.');
    return false;
  }
  root.openSettings = openUnifiedSettings;
  root.v45OpenSettings = openUnifiedSettings;
  root.v556OpenSettings = openUnifiedSettings;
  root.v557OpenSettings = openUnifiedSettings;
  const selectors = [
    '#v5490-settings-sidebar-button','#v56-public-settings-button','#v45-settings-button',
    '#p2-open-general-settings','#p2-open-profile','[data-open-settings="true"]',
    '[data-action="open-settings"]'
  ].join(',');
  doc.addEventListener('click', event => {
    const target=event.target;
    if(!target?.closest)return;
    const button=target.closest(selectors);
    if(!button)return;
    event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
    openUnifiedSettings();
  },true);
  if(!$('aseel-v557-settings-fallback-style')){
    const style=doc.createElement('style');style.id='aseel-v557-settings-fallback-style';
    style.textContent=`
      #v45-settings-overlay{z-index:61000!important}
      #v45-settings-overlay .v45-panel{background:#f8faf7!important;color:#18251e!important;border:2px solid #d5b44a!important;border-radius:22px!important}
      #v45-settings-overlay .v45-title{color:#075b43!important;border-bottom:1px solid #dce5dc!important}
      #v45-settings-overlay .v46-settings-section{background:#fff!important;color:#20362a!important;border:1px solid #dbe5dc!important;border-radius:14px!important;padding:12px!important;margin:10px 0!important}
      #v45-settings-overlay .v46-settings-section h3{color:#075b43!important}
      #v45-settings-overlay .v45-note{color:#52645a!important}
      #v45-settings-overlay .v45-field{background:#fff!important;color:#183226!important;border:1px solid #cbd5cc!important}
    `;
    (doc.head||doc.documentElement).appendChild(style);
  }
  doc.documentElement.dataset.aseelSettingsRuntime='55.7.0';
  root.ASEEL_SETTINGS_ENTRY_COMPAT=Object.freeze({version:'55.7.0',openSettings:openUnifiedSettings});
})(window,document);
