(function () {
  'use strict';
  const KEY = 'almutamayiz_policy_consent_v21';
  const VERSION = '44.0';
  let ready = false;
  let busy = false;
  const $ = (id) => document.getElementById(id);
  const nativeAndroid = () => {
    try {
      const cap = window.Capacitor;
      return !!(cap && cap.isNativePlatform?.() && cap.getPlatform?.() === 'android');
    } catch (_) { return false; }
  };
  function record() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY) || 'null');
      return value && value.version === VERSION && value.acceptedAt ? value : null;
    } catch (_) {
      try {
        const value = JSON.parse(sessionStorage.getItem(KEY) || 'null');
        return value && value.version === VERSION && value.acceptedAt ? value : null;
      } catch (_) { return null; }
    }
  }
  const hasConsent = () => !!record();
  function hide(id) {
    const el = $(id);
    if (!el) return;
    el.hidden = true;
    el.classList.add('hidden');
    Object.assign(el.style, {display:'none', visibility:'hidden', pointerEvents:'none'});
    el.setAttribute('aria-hidden','true');
  }
  function showConsent() {
    const modal=$('privacy-policy-modal'), checkbox=$('policy-consent-check-v21'), button=$('policy-accept-v21');
    if (!modal || !checkbox || !button) {
      console.error('[55.13] Privacy policy controls are missing; do not bypass consent.');
      let fallback = $('aseel-startup-policy-error');
      if (!fallback) {
        fallback = document.createElement('section');
        fallback.id = 'aseel-startup-policy-error';
        fallback.dir = 'rtl';
        fallback.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#090e17;color:#fff;text-align:center;font:700 15px/2 system-ui';
        fallback.innerHTML = '<p>تعذر تحميل صفحة سياسة الخصوصية. لم يتم تجاوز الموافقة.</p><button type="button" style="padding:12px 22px;border-radius:12px;background:#d4af37;color:#111827;font-weight:900" onclick="location.reload()">إعادة المحاولة</button>';
        document.body.appendChild(fallback);
      }
      return false;
    }
    hide('v39-first-screen');
    hide('aseel-v56-startup-splash');
    modal.hidden=false;
    modal.classList.remove('hidden');
    Object.assign(modal.style,{position:'fixed',inset:'0',zIndex:'130000',display:'flex',visibility:'visible',pointerEvents:'auto',alignItems:'center',justifyContent:'center',padding:'12px',background:'rgba(0,0,0,.94)',overflowY:'auto',touchAction:'pan-y'});
    const card=modal.firstElementChild;
    if(card)Object.assign(card.style,{display:'block',position:'relative',width:'min(100%,480px)',maxHeight:'92dvh',overflowY:'auto',margin:'auto',background:'#111927',color:'#fff',border:'2px solid #d4af37',borderRadius:'18px',padding:'16px',pointerEvents:'auto'});
    const content=$('privacy-policy-content');
    if(content)Object.assign(content.style,{display:'block',maxHeight:'48dvh',overflowY:'auto',overscrollBehavior:'contain',touchAction:'pan-y',pointerEvents:'auto',padding:'8px 3px'});
    const label=checkbox.closest('label');
    if(label)Object.assign(label.style,{display:'flex',alignItems:'center',gap:'10px',padding:'12px 2px',minHeight:'48px',pointerEvents:'auto',cursor:'pointer'});
    Object.assign(checkbox.style,{display:'inline-block',width:'22px',height:'22px',minWidth:'22px',margin:'0',opacity:'1',pointerEvents:'auto',position:'relative',zIndex:'2',accentColor:'#2563eb'});
    checkbox.disabled=false;
    checkbox.checked=false;
    checkbox.removeAttribute('onchange');
    button.disabled=true;
    button.textContent='موافق والمتابعة';
    button.removeAttribute('onclick');
    button.style.minHeight='48px';
    const close=modal.querySelector('button[aria-label="إغلاق السياسة"]');
    if(close)close.style.display='none';
    const hint=$('policy-read-hint-v21');
    if(hint)hint.textContent='اقرأ البنود، ثم حدّد مربع الموافقة للمتابعة.';
    if(content)content.removeAttribute('onscroll');
    document.body.style.overflow='hidden';
    refreshButton();
    return true;
  }
  function refreshButton() {
    const b=$('policy-accept-v21'), c=$('policy-consent-check-v21');
    if(b)b.disabled=!(c && c.checked && !busy);
  }
  function enterHome() {
    hide('privacy-policy-modal');
    hide('v39-first-screen');
    hide('aseel-v56-startup-splash');
    const help=$('v52-install-help');
    if(help){help.hidden=true;help.style.display='none';help.setAttribute('aria-hidden','true');}
    document.body.style.overflow='';
    // Home is already the static default. Avoid switchTab(): it invokes a long
    // chain of legacy render hooks synchronously and caused the Android hang.
    document.querySelectorAll('.tab-section').forEach(el=>el.classList.toggle('active',el.id==='tab-home'));
    document.querySelectorAll('.nav-item').forEach(el=>el.classList.toggle('active',el.id==='bnav-home'));
    $('tab-home')?.classList.add('active');
    if(!ready){
      ready=true;
      window.dispatchEvent(new CustomEvent('aseel:policy-accepted'));
      window.dispatchEvent(new CustomEvent('aseel:main-ui-ready'));
    }
    setTimeout(()=>{
      try { if(typeof window.renderHomeItems==='function')window.renderHomeItems(); }
      catch(error){
        console.error('[55.13] Deferred home render failed:',error);
        const host=$('home-items-grid');
        if(host&&!host.children.length){host.textContent='تعذر تحميل الأصناف الآن. أعد المحاولة من زر تحديث الصفحة.';host.style.cssText='color:#fcd34d;text-align:center;padding:18px;font-size:13px';}
      }
    },180);
    return true;
  }
  function accept() {
    if(busy)return false;
    const checkbox=$('policy-consent-check-v21');
    if(!checkbox?.checked){const hint=$('policy-read-hint-v21');if(hint)hint.textContent='حدّد مربع الموافقة أولاً حتى نتمكن من المتابعة.';return false;}
    busy=true;refreshButton();
    const value={version:VERSION,acceptedAt:new Date().toISOString(),policyUpdatedAt:'2026-12-22'};
    let saved=false;
    try{localStorage.setItem(KEY,JSON.stringify(value));saved=true;}
    catch(error){
      console.warn('[55.13] Persistent consent storage failed:',error);
      try{sessionStorage.setItem(KEY,JSON.stringify(value));saved=true;}catch(sessionError){console.error('[55.13] Session consent storage failed:',sessionError);}
    }
    if(!saved){
      busy=false;refreshButton();
      const hint=$('policy-read-hint-v21');if(hint)hint.textContent='تعذر حفظ الموافقة على هذا الجهاز. أعد المحاولة.';
      return false;
    }
    return enterHome();
  }
  function retireLegacyWebWorker() {
    if (!nativeAndroid() || !('serviceWorker' in navigator)) return;
    try {
      navigator.serviceWorker.getRegistrations().then(async (registrations) => {
        const legacy = registrations.filter((registration) => {
          const workers = [registration.active, registration.waiting, registration.installing].filter(Boolean);
          return workers.some((worker) => {
            try { return new URL(worker.scriptURL).pathname.endsWith('/app-shell-sw.js'); }
            catch (_) { return false; }
          });
        });
        let cacheNames = [];
        try { cacheNames = await caches.keys(); } catch (_) {}
        const oldShellCaches = cacheNames.filter((name) => name.startsWith('alaseel-app-shell-'));
        await Promise.all([
          ...legacy.map((registration) => registration.unregister().catch(() => false)),
          ...oldShellCaches.map((name) => caches.delete(name).catch(() => false))
        ]);

        // Unregistering does not detach the current document from its controller.
        // Reload once so the next Android launch uses the APK-bundled assets directly.
        let reloadAttempted = false;
        try { reloadAttempted = sessionStorage.getItem('aseel_native_sw_retired_reload_v3') === '1'; } catch (_) {}
        if (legacy.length && navigator.serviceWorker.controller && !reloadAttempted) {
          try { sessionStorage.setItem('aseel_native_sw_retired_reload_v1', '1'); } catch (_) {}
          setTimeout(() => window.location.reload(), 300);
        } else if (reloadAttempted) {
          try { sessionStorage.removeItem('aseel_native_sw_retired_reload_v1'); } catch (_) {}
        }
      }).catch((error) => console.warn('[55.13] Legacy web-worker cleanup postponed:', error));
    } catch (error) {
      console.warn('[55.13] Legacy web-worker cleanup unavailable:', error);
    }
  }

  function bind() {
    retireLegacyWebWorker();
    const checkbox=$('policy-consent-check-v21'), button=$('policy-accept-v21');
    if(checkbox&&!checkbox.dataset.aseel5511Bound){
      checkbox.dataset.aseel5511Bound='1';
      checkbox.addEventListener('change',refreshButton);
    }
    if(button){button.type='button';button.removeAttribute('onclick');}
    document.addEventListener('click',event=>{
      const target=event.target;
      if(!target?.closest)return;
      if(!target.closest('#policy-accept-v21'))return;
      event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();accept();
    },true);
    if(nativeAndroid())$('v52-install-help')?.remove();
    window.extra21HasConsent=hasConsent;
    window.extra21GetConsent=record;
    window.showPrivacyPolicyV21=showConsent;
    window.closePrivacyPolicyV21=()=>hasConsent()?enterHome():showConsent();
    window.checkPolicyReachedEndV21=()=>{};
    window.updatePolicyConsentButtonV21=refreshButton;
    window.acceptPolicyV21=accept;
    window.AseelStartupGate=Object.freeze({hasConsent,open:showConsent,accept,nativeAndroid});
    if(hasConsent())enterHome();else showConsent();
  }
  try{
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});
    else bind();
  }catch(error){
    console.error('[55.13] Startup gate failed safely:',error);
    enterHome();
  }
})();