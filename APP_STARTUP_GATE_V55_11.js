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
      console.error('[55.16] Privacy policy controls are missing; do not bypass consent.');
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
  function installNativeRenderGuards() {
    if(!nativeAndroid()||window.__ASEEL_NATIVE_RENDER_GUARD__?.installed)return;
    const state={installed:true,version:'55.20.0',blocked:{renderHomeItems:0,renderMenu:0},lastBlock:{}};
    const bind=(name,tab)=>{
      const original=window[name];
      if(typeof original!=='function'||original.__aseelNativeConsentGuard)return;
      const guarded=function(){
        const active=document.querySelector('.tab-section.active[id^="tab-"]')?.id||'';
        const cloudRefreshPause=name==='renderHomeItems'&&window.__ASEEL_NATIVE_CLOUD_REFRESH_ACTIVE__===true;
        if(!hasConsent()||active!=='tab-'+tab||cloudRefreshPause){
          state.blocked[name]=(state.blocked[name]||0)+1;
          state.lastBlock[name]={activeTab:active,consent:hasConsent(),cloudRefreshPause,at:Date.now()};
          if(cloudRefreshPause)window.__ASEEL_NATIVE_HOME_RENDER_DEFERRED__={reason:'cloud-refresh',at:Date.now()};
          return false;
        }
        return original.apply(this,arguments);
      };
      guarded.__aseelNativeConsentGuard=true;
      guarded.__aseelOriginal=original;
      window[name]=guarded;
      try{if(name==='renderHomeItems')renderHomeItems=guarded;else if(name==='renderMenu')renderMenu=guarded;}catch(_){}
    };
    bind('renderHomeItems','home');
    bind('renderMenu','menu');
    window.__ASEEL_NATIVE_RENDER_GUARD__=state;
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
    const renderHomeWhenCloudSettles=(startedAt)=>{
      const native=nativeAndroid();
      const cloud=window.AseelSharedCloudSyncV57;
      const state=cloud?.getState?.()||null;
      const online=native&&window.navigator?.onLine!==false;
      const refreshStarted=Number(state?.refreshAttempts||0)>0;
      const refreshBusy=state?.refreshInProgress===true||window.__ASEEL_NATIVE_CLOUD_REFRESH_ACTIVE__===true;
      // On a connected native launch, do not decode/rebuild the home catalogue
      // alongside the first cloud refresh. Keep the existing local shell visible.
      if(online&&(!refreshStarted||refreshBusy)&&Date.now()-startedAt<20000){
        window.__ASEEL_NATIVE_HOME_RENDER_DEFERRED__={
          reason:refreshBusy?'first-cloud-refresh':'waiting-for-first-cloud-refresh',
          at:Date.now(),refreshAttempts:Number(state?.refreshAttempts||0)
        };
        setTimeout(()=>renderHomeWhenCloudSettles(startedAt),180);
        return;
      }
      if(native&&window.__ASEEL_NATIVE_HOME_RENDER_DEFERRED__){
        window.__ASEEL_NATIVE_HOME_RENDER_DEFERRED__.releasedAt=Date.now();
        window.__ASEEL_NATIVE_HOME_RENDER_DEFERRED__.reason='first-cloud-refresh-settled';
      }
      try { if(typeof window.renderHomeItems==='function')window.renderHomeItems(); }
      catch(error){
        console.error('[55.16] Deferred home render failed:',error);
        const host=$('home-items-grid');
        if(host&&!host.children.length){host.textContent='تعذر تحميل الأصناف الآن. أعد المحاولة من زر تحديث الصفحة.';host.style.cssText='color:#fcd34d;text-align:center;padding:18px;font-size:13px';}
      }
    };
    setTimeout(()=>renderHomeWhenCloudSettles(Date.now()),180);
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
      console.warn('[55.16] Persistent consent storage failed:',error);
      try{sessionStorage.setItem(KEY,JSON.stringify(value));saved=true;}catch(sessionError){console.error('[55.16] Session consent storage failed:',sessionError);}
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
          try { sessionStorage.setItem('aseel_native_sw_retired_reload_v3', '1'); } catch (_) {}
          setTimeout(() => window.location.reload(), 300);
        } else if (reloadAttempted) {
          try { sessionStorage.removeItem('aseel_native_sw_retired_reload_v3'); } catch (_) {}
        }
      }).catch((error) => console.warn('[55.16] Legacy web-worker cleanup postponed:', error));
    } catch (error) {
      console.warn('[55.16] Legacy web-worker cleanup unavailable:', error);
    }
  }


  function localBootSnapshot() {
    let storageReady=true; try { localStorage.getItem('almutamayiz_items_v16'); } catch (_) { storageReady=false; }
    const items=Array.isArray(window.appItems)?window.appItems:null;
    return {storageReady,appItemsReady:!!items&&items.length>0,itemCount:items?items.length:0,
      homeReady:!!$('tab-home')&&!!$('bnav-home')&&!!document.querySelector('.bottom-nav'),
      supabaseSdkReady:!!(window.supabase&&typeof window.supabase.createClient==='function'),
      supabaseClientReady:!!window.supabaseClientV45};
  }
  function waitForLocalStartup(onReady) {
    const started=Date.now(),minimum=started+220,deadline=started+2500;let done=false,overlay=null;
    try {
      overlay=document.createElement('section');overlay.id='aseel-local-startup-overlay';overlay.dir='rtl';
      overlay.setAttribute('role','status');overlay.setAttribute('aria-live','polite');
      overlay.style.cssText='position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#090e17;color:#fff;text-align:center;font:800 15px/1.9 system-ui;pointer-events:auto';
      overlay.innerHTML='<img src="assets/originals/brand-flame-original.png" alt="المتميز الأصيل" style="width:106px;height:106px;object-fit:contain"><span aria-hidden="true" style="width:32px;height:32px;border:3px solid #334155;border-top-color:#d4af37;border-radius:50%;animation:aseel-local-boot-spin .8s linear infinite"></span><b>جاري فتح التطبيق... انتظر قليلاً</b><small style="color:#cbd5e1;font-weight:500">يتم تجهيز البيانات المحفوظة على الجهاز</small>';
      const style=document.createElement('style');style.id='aseel-local-startup-style';style.textContent='@keyframes aseel-local-boot-spin{to{transform:rotate(360deg)}}';
      document.head?.appendChild(style);document.body?.appendChild(overlay);
    } catch (_) {}
    function finish(reason,snapshot){
      if(done)return;done=true;
      const state={...snapshot,completed:true,localReady:!!(snapshot.appItemsReady&&snapshot.homeReady),reason,elapsedMs:Date.now()-started};
      window.__ASEEL_LOCAL_BOOT_READY__=state;
      if(!state.localReady)console.warn('[55.16] Local startup deadline reached; continuing with available on-device fallback.',state);
      setTimeout(()=>{try{overlay?.remove();document.getElementById('aseel-local-startup-style')?.remove();}catch(_){}try{onReady?.(state);}catch(error){console.error('[55.16] Local startup continuation failed:',error);}},Math.max(0,minimum-Date.now()));
    }
    function poll(){const state=localBootSnapshot();if(state.appItemsReady&&state.homeReady){finish('local-ready',state);return;}if(Date.now()>=deadline){finish('local-fallback',state);return;}setTimeout(poll,60);}
    poll();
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
    installNativeRenderGuards();
    window.extra21HasConsent=hasConsent;
    window.extra21GetConsent=record;
    window.showPrivacyPolicyV21=showConsent;
    window.closePrivacyPolicyV21=()=>hasConsent()?enterHome():showConsent();
    window.checkPolicyReachedEndV21=()=>{};
    window.updatePolicyConsentButtonV21=refreshButton;
    window.acceptPolicyV21=accept;
    window.AseelStartupGate=Object.freeze({hasConsent,open:showConsent,accept,nativeAndroid,localBootState:()=>window.__ASEEL_LOCAL_BOOT_READY__||null});
    waitForLocalStartup(()=>{if(hasConsent())enterHome();else showConsent();});
  }
  try{
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});
    else bind();
  }catch(error){
    console.error('[55.16] Startup gate failed safely:',error);
    enterHome();
  }
})();