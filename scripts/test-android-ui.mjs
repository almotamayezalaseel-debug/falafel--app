import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'www');
const MIME = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8',
  '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp',
  '.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2',
  '.ttf':'font/ttf','.ico':'image/x-icon'
};
const fail = (message) => { throw new Error('ANDROID UI TEST FAILED: ' + message); };

async function serve() {
  const server = http.createServer(async (req,res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const file = path.resolve(WEB, relative);
      if (!file.startsWith(WEB + path.sep) && file !== path.join(WEB,'index.html')) {
        res.writeHead(403);res.end('Forbidden');return;
      }
      const body = await fs.readFile(file);
      res.writeHead(200, {'Content-Type':MIME[path.extname(file).toLowerCase()]||'application/octet-stream','Cache-Control':'no-store'});
      res.end(body);
    } catch {
      res.writeHead(404, {'Content-Type':'text/plain; charset=utf-8'});res.end('Not found');
    }
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return {server,url:'http://127.0.0.1:'+server.address().port+'/'};
}

const checks = [];
const check = (name, ok, detail='') => {
  checks.push({name,ok:!!ok,detail});
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
  if (!ok) fail(name + (detail ? ': ' + detail : ''));
};

let server, browser;
try {
  if (!await fs.stat(path.join(WEB,'index.html')).catch(()=>null)) fail('www/index.html missing');
  console.log('Starting mobile browser smoke tests against: ' + WEB);
  server = await serve();
  console.log('Static web server ready at ' + server.url);
  browser = await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  console.log('Chromium launched; preparing Android-sized viewport and native bridge stubs.');
  const context = await browser.newContext({
    viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,
    serviceWorkers:'block'
  });
  const page = await context.newPage();
  const pageErrors = [];
  const fatalConsole = [];
  page.on('pageerror',error=>pageErrors.push(String(error?.stack||error)));
  page.on('console',message=>{
    if (message.type() === 'error' && /Uncaught|ReferenceError|TypeError|SyntaxError|is not a function|Cannot read properties/i.test(message.text())) {
      fatalConsole.push(message.text());
    }
  });

  await page.addInitScript(() => {
    const nativeState = {exitCalls:0,screenEnabled:false,downloads:0};
    window.__ASEEL_NATIVE_TEST__ = nativeState;
    window.Capacitor = {
      isNativePlatform:()=>true,
      getPlatform:()=> 'android',
      registerPlugin:(name)=>{
        if(name==='ScreenSecurity') return {
          getStatus:async()=>({enabled:nativeState.screenEnabled}),
          setEnabled:async({enabled})=>{nativeState.screenEnabled=!!enabled;return {enabled:nativeState.screenEnabled};}
        };
        if(name==='ApkUpdater') return {
          getAppInfo:async()=>({versionName:'1.0.999',versionCode:999}),
          downloadApk:async()=>{nativeState.downloads++;return {queued:true};},
          getDownloadStatus:async()=>({status:'success',progress:100}),
          installDownloaded:async()=>({launched:true})
        };
        if(name==='AppExit') return {exitApp:async()=>{nativeState.exitCalls++;return {ok:true};}};
        return {};
      }
    };
  });

  await page.addInitScript(() => {
    window.__ASEEL_LONG_TASKS__ = [];
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (window.__ASEEL_LONG_TASKS__) {
            window.__ASEEL_LONG_TASKS__.push({duration:entry.duration,startTime:entry.startTime});
          }
        }
      });
      observer.observe({entryTypes:['longtask']});
    } catch (_) {}
  });

  await page.route('https://**/*',route=>route.fulfill({
    status:503,contentType:'application/json',body:'{"message":"offline smoke-test network stub"}'
  }));
  console.log('Opening staged Android web app.');
  await page.goto(server.url,{waitUntil:'domcontentloaded',timeout:30000});
  const bootDeadline=Date.now()+15000;let bootDiagnostic=null;
  while(Date.now()<bootDeadline){
    try{bootDiagnostic=await page.evaluate(()=>({readyState:document.readyState,appItemsReady:Array.isArray(window.appItems)&&window.appItems.length>0,itemCount:Array.isArray(window.appItems)?window.appItems.length:0,supabaseSdkReady:!!(window.supabase&&window.supabase.createClient),supabaseClientReady:!!window.supabaseClientV45,localBoot:window.__ASEEL_LOCAL_BOOT_READY__||null,policyReady:!!document.getElementById('privacy-policy-modal')}));}catch(error){bootDiagnostic={error:String(error)};}
    if(bootDiagnostic?.readyState==='complete'&&bootDiagnostic?.policyReady&&bootDiagnostic?.appItemsReady&&bootDiagnostic?.localBoot?.completed)break;
    await page.waitForTimeout(120);
  }
  if(!bootDiagnostic?.appItemsReady||!bootDiagnostic?.policyReady||!bootDiagnostic?.localBoot?.completed)throw new Error('Local startup did not become ready within 15 seconds. Components: '+JSON.stringify(bootDiagnostic));
  console.log('Local startup is ready. Components: '+JSON.stringify(bootDiagnostic));
  // Local boot readiness is published before the intentional 220ms splash minimum expires.
  // Wait for the real overlay cleanup; do not mistake its brief, expected animation for a stuck startup.
  await page.waitForFunction(()=>!document.getElementById('aseel-local-startup-overlay') &&
    !document.getElementById('aseel-local-startup-style'),null,{timeout:5000});
  const initial = await page.evaluate(()=>({
    title:document.title,
    policyVisible:getComputedStyle(document.getElementById('privacy-policy-modal')).display!=='none',
    policyZ:Number.parseInt(getComputedStyle(document.getElementById('privacy-policy-modal')).zIndex||'0',10)||0,
    navZ:Number.parseInt(getComputedStyle(document.querySelector('.bottom-nav')).zIndex||'0',10)||0,
    consentEnabled:document.getElementById('policy-consent-check-v21')?.disabled===false,
    itemCount:window.appItems.length,
    supabaseReady:!!window.supabaseClientV45,
    supabaseSdkReady:!!(window.supabase&&window.supabase.createClient),
    startupOverlayHidden:!document.getElementById('aseel-local-startup-overlay'),
    localBootReady:window.__ASEEL_LOCAL_BOOT_READY__?.localReady===true,
    localBootElapsed:window.__ASEEL_LOCAL_BOOT_READY__?.elapsedMs??null
  }));
  check('first-launch consent and local runtime',initial.policyVisible && initial.policyZ>initial.navZ && initial.consentEnabled && initial.itemCount>=10 && initial.supabaseReady && initial.startupOverlayHidden && initial.localBootReady,JSON.stringify(initial));

  const consentButton = await page.evaluate(()=>{
    const checkbox=document.getElementById('policy-consent-check-v21');
    const button=document.getElementById('policy-accept-v21');
    if(!checkbox||!button)return {ok:false,reason:'policy-controls-missing'};
    checkbox.checked=true;
    checkbox.dispatchEvent(new Event('change',{bubbles:true}));
    const enabled=!button.disabled;
    button.click();
    return {ok:enabled};
  });
  check('privacy consent acceptance',consentButton.ok,JSON.stringify(consentButton));
  await page.waitForFunction(()=>document.getElementById('privacy-policy-modal')?.style.display==='none' &&
    document.getElementById('tab-home')?.classList.contains('active'),null,{timeout:8000});

  const home = await page.evaluate(()=>({
    cards:document.querySelectorAll('#home-items-grid > *').length,
    statusVisible:getComputedStyle(document.getElementById('v40-restaurant-status')).display!=='none',
    statusText:document.getElementById('v40-restaurant-status')?.innerText||'',
    navItems:document.querySelectorAll('.bottom-nav .nav-item').length,
    navHeight:document.querySelector('.bottom-nav')?.getBoundingClientRect().height||0,
    navBottom:document.querySelector('.bottom-nav')?.getBoundingClientRect().bottom||0,
    viewportHeight:innerHeight,
    headerLogoWidth:document.getElementById('header-logo-img')?.getBoundingClientRect().width||0,
    brokenVisibleImages:[...document.images].filter(image=>image.complete && image.naturalWidth===0 && image.getBoundingClientRect().width>0).length
  }));
  check('home header, exact service status, bottom nav and local images',
    home.cards>0 && home.statusVisible && ['مفتوح','مغلق'].includes(home.statusText.trim()) &&
    home.navItems>=4 && home.navHeight>=60 && Math.abs(home.navBottom-home.viewportHeight)<=2 &&
    home.headerLogoWidth>0 && home.brokenVisibleImages===0,JSON.stringify(home));

  const safeRuntime = await page.evaluate(()=>({
    installed:window.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.installed===true,
    version:window.AseelAndroidSafeInteractions?.version||'',
    router:typeof window.switchTab==='function',
    bottomNavOnBody:window.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.bottomNavOnBody===true,
    bottomNavZIndex:window.__ASEEL_ANDROID_SAFE_INTERACTIONS__?.bottomNavZIndex||''
  }));
  check('Android tap-safe navigation runtime installed',
    safeRuntime.installed && safeRuntime.version==='55.16.0' && safeRuntime.router &&
    safeRuntime.bottomNavOnBody && safeRuntime.bottomNavZIndex==='2000',
    JSON.stringify(safeRuntime));

  await page.evaluate(()=>{window.__ASEEL_LONG_TASKS__=[];});
  await page.locator('#bnav-menu').click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('tab-menu')?.classList.contains('active'),null,{timeout:5000});
  check('real bottom-menu tap changes screen without freezing',
    await page.evaluate(()=>document.getElementById('tab-menu')?.classList.contains('active')));

  await page.locator('#bnav-home').click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('tab-home')?.classList.contains('active'),null,{timeout:5000});
  check('real bottom-home tap returns to home',
    await page.evaluate(()=>document.getElementById('tab-home')?.classList.contains('active')));

  await page.locator('button[onclick="openSidebar()"]').click({timeout:5000});
  const sidebarButton = await page.evaluate(()=>document.getElementById('sidebar')?.classList.contains('open'));
  check('real top sidebar tap opens the navigation drawer',sidebarButton);
  await page.evaluate(()=>window.closeSidebar?.());

  await page.locator('#header-login-btn').click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('tab-auth')?.classList.contains('active'),null,{timeout:5000});
  const authScreen = await page.evaluate(()=>({
    active:document.getElementById('tab-auth')?.classList.contains('active'),
    phone:!!document.getElementById('auth-phone'),
    password:!!document.getElementById('auth-pass'),
    cloudClient:!!window.supabaseClientV45
  }));
  check('header login opens the Yemeni phone authentication screen',
    authScreen.active && authScreen.phone && authScreen.password && authScreen.cloudClient,JSON.stringify(authScreen));

  await page.locator('#header-robot-btn').click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('tab-chat')?.classList.contains('active'),null,{timeout:5000});
  await page.evaluate(()=>{
    const input=document.getElementById('bot-input');
    if(input)input.value='ايش عندكم';
    window.sendBot?.();
  });
  await page.waitForFunction(()=>document.getElementById('bot-msgs')?.innerText.includes('أنت: ايش عندكم'),null,{timeout:5000});
  const bot = await page.evaluate(()=>({
    active:document.getElementById('tab-chat')?.classList.contains('active'),
    answer:document.getElementById('bot-msgs')?.innerText||''
  }));
  check('top robot button opens the assistant and answers from the local menu',
    bot.active && /4 حبات فلافل|هذه تشكيلة/.test(bot.answer),bot.answer.slice(-400));

  console.log('Assistant is full-screen; close it through its visible back control before using bottom navigation.');
  const assistantClose = await page.evaluate(()=>{
    const button=document.getElementById('aseel-chat-close');
    if(!button)return {exists:false,visible:false};
    const rect=button.getBoundingClientRect(),style=getComputedStyle(button);
    return {exists:true,visible:rect.width>0&&rect.height>0&&style.display!=='none'&&style.visibility!=='hidden'};
  });
  check('assistant exposes a visible back control while full-screen',assistantClose.exists&&assistantClose.visible,JSON.stringify(assistantClose));
  await page.locator('#aseel-chat-close').click({timeout:5000});
  await page.waitForFunction(()=>{
    const chat=document.getElementById('tab-chat');
    return !chat?.classList.contains('active') && !chat?.classList.contains('extra20-chat-open') &&
      getComputedStyle(chat).display==='none' && !document.body.classList.contains('extra20-chat-mode');
  },null,{timeout:5000});
  const chatClosed = await page.evaluate(()=>({
    active:document.getElementById('tab-chat')?.classList.contains('active')===true,
    pinned:document.getElementById('tab-chat')?.classList.contains('extra20-chat-open')===true,
    display:getComputedStyle(document.getElementById('tab-chat')).display,
    bodyLocked:document.body.classList.contains('extra20-chat-mode'),
    homeActive:document.getElementById('tab-home')?.classList.contains('active')===true,
    bottomNavVisible:getComputedStyle(document.querySelector('.bottom-nav')).display!=='none'
  }));
  check('assistant close restores home, bottom navigation and page interaction',
    !chatClosed.active && !chatClosed.pinned && chatClosed.display==='none' &&
    !chatClosed.bodyLocked && chatClosed.homeActive && chatClosed.bottomNavVisible,JSON.stringify(chatClosed));
  await page.locator('#bnav-menu').click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('tab-menu')?.classList.contains('active'),null,{timeout:5000});
  check('bottom menu remains responsive immediately after assistant closes',
    await page.evaluate(()=>document.getElementById('tab-menu')?.classList.contains('active')===true));
  const menu = await page.evaluate(()=>({
    cards:document.querySelectorAll('#menu-items-grid > *').length,
    categories:[...document.querySelectorAll('#v37-category-nav button')].map(button=>button.textContent),
    hasRamadan:[...document.querySelectorAll('#v37-category-nav button')].some(button=>button.textContent.includes('رمضان'))
  }));
  check('menu and disabled Ramadan section',menu.cards>0 && menu.categories.length>=5 && !menu.hasRamadan,JSON.stringify(menu));

  await page.evaluate(()=>{
    const input=document.getElementById('menu-search-input');
    if(input){input.value='فلافل';input.dispatchEvent(new Event('input',{bubbles:true}));}
  });
  await page.waitForTimeout(250);
  const search = await page.evaluate(()=>({
    value:document.getElementById('menu-search-input')?.value||'',
    cards:document.querySelectorAll('#menu-items-grid > *').length
  }));
  await page.locator('#menu-search-submit').click({timeout:5000});
  await page.waitForTimeout(200);
  const afterSearchButton=await page.locator('#menu-items-grid > *').count();
  check('menu search button executes local search',search.value==='فلافل'&&search.cards>0&&afterSearchButton>0,JSON.stringify({...search,afterSearchButton}));

  console.log('Menu/search checks passed. Testing home cards after a real tab navigation.');
  const syncGate=await page.evaluate(()=>{const api=window.AseelSharedCloudSyncV57;const state=api?.getState?.()||{};return {installed:api?.installed===true,pollIntervalMs:state.pollIntervalMs,ownerVerified:state.ownerVerified};});
  check('shared cloud refresh runtime is installed with 45-second foreground polling',syncGate.installed&&syncGate.pollIntervalMs===45000,JSON.stringify(syncGate));

  await page.locator('#bnav-home').click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('tab-home')?.classList.contains('active'),null,{timeout:5000});
  const homeButtonDiagnostics = await page.evaluate(()=>({
    active:document.getElementById('tab-home')?.classList.contains('active')===true,
    cardCount:document.querySelectorAll('#home-items-grid .product-card').length,
    childCount:document.getElementById('home-items-grid')?.children.length||0,
    buttonCount:document.querySelectorAll('#home-items-grid button:not([disabled])').length,
    actionButtonCount:document.querySelectorAll('#home-items-grid button[onclick*="v22ConfigureItem("]').length,
    firstButtons:[...document.querySelectorAll('#home-items-grid button')].slice(0,5).map(button=>({
      text:(button.innerText||'').trim(),
      onclick:button.getAttribute('onclick')||'',
      disabled:button.disabled
    })),
    router:window.AseelAndroidSafeInteractions?.getState?.()||null
  }));
  check('home cards and action buttons render after returning from the menu',
    homeButtonDiagnostics.active && homeButtonDiagnostics.actionButtonCount>0,
    JSON.stringify(homeButtonDiagnostics));
  const homeAddButton = page.locator('#home-items-grid button[onclick*="v22ConfigureItem("]').first();
  await homeAddButton.click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('v22-item-modal') &&
    !document.getElementById('v22-item-modal').classList.contains('hidden'),null,{timeout:5000});
  const customizer = await page.evaluate(()=>({
    heading:document.querySelector('#v22-item-modal h3')?.textContent||'',
    freeOptions:document.querySelectorAll('#v41-item-station-options [data-v55-free-option]').length,
    dialogVisible:!!document.getElementById('v22-item-modal') && !document.getElementById('v22-item-modal').classList.contains('hidden')
  }));
  check('real home-card add tap opens item customizer and free add-ons',customizer.dialogVisible && customizer.freeOptions>=1,JSON.stringify(customizer));

  const churn = await page.evaluate(async()=>{
    const box=document.getElementById('v41-item-station-options');
    let mutations=0;
    const observer=new MutationObserver(records=>mutations+=records.length);
    observer.observe(box,{childList:true,subtree:true});
    await new Promise(resolve=>setTimeout(resolve,450));
    observer.disconnect();
    return mutations;
  });
  check('free-add-on observer settles without a render loop',churn<=2,'mutation records after settling: '+churn);

  console.log('Customizer stable; adding a free option and saving the item to cart.');
  await page.locator('#v41-item-station-options [data-v55-free-option]').first().click({timeout:5000});
  await page.locator('#v22-item-modal button[onclick*="v22CommitItem"]').click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('cart-badge')?.textContent.trim()==='1',null,{timeout:5000});
  // Do not let the next real navigation tap race the customizer close
  // animation/state transition after the item has been committed.
  await page.waitForFunction(()=>{
    const modal=document.getElementById('v22-item-modal');
    return !modal || modal.classList.contains('hidden') || getComputedStyle(modal).display==='none';
  },null,{timeout:5000});
  // Closing the customizer does not necessarily restore the scroll-hidden
  // navigation chrome. Return the page to its top using the real scroll path,
  // then require the bottom bar's actual hit area to be inside the viewport.
  await page.evaluate(()=>{
    window.scrollTo(0,0);
    if (document.scrollingElement) document.scrollingElement.scrollTop=0;
    document.documentElement.scrollTop=0;
    document.body.scrollTop=0;
  });
  await page.waitForFunction(()=>{
    const nav=document.querySelector('.bottom-nav');
    const button=document.getElementById('bnav-menu');
    if (!nav || !button || document.documentElement.classList.contains('aseel-chrome-hidden')) return false;
    const rect=button.getBoundingClientRect();
    const style=getComputedStyle(button);
    return style.display!=='none' && style.visibility!=='hidden' &&
      rect.width>0 && rect.height>0 && rect.top>=0 && rect.bottom<=window.innerHeight;
  },null,{timeout:5000});
  const menuTapTarget=await page.evaluate(()=>{
    const button=document.getElementById('bnav-menu');
    const rect=button.getBoundingClientRect();
    return {top:Math.round(rect.top),bottom:Math.round(rect.bottom),
      viewportHeight:window.innerHeight,
      chromeHidden:document.documentElement.classList.contains('aseel-chrome-hidden'),
      scrollTop:document.scrollingElement?.scrollTop||0};
  });
  console.log('Bottom navigation restored to the real viewport before the next tap: '+JSON.stringify(menuTapTarget));
  await page.locator('#bnav-menu').click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('tab-menu')?.classList.contains('active'),null,{timeout:5000});
  await page.locator('#bnav-cart').click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('tab-cart')?.classList.contains('active'),null,{timeout:5000});
  const cart = await page.evaluate(()=>({
    badge:document.getElementById('cart-badge')?.textContent.trim(),
    containsFreeAddon:document.getElementById('tab-cart')?.innerText.includes('سحاوق عدني') ||
      document.getElementById('tab-cart')?.innerText.includes('شطة'),
    priorityButtons:document.querySelectorAll('#tab-cart [data-priority],#tab-cart .priority-btn').length,
    fulfillmentButtons:document.querySelectorAll('#tab-cart [data-fulfillment],#tab-cart .fulfillment-btn').length,
    cashVisible:[...document.querySelectorAll('#tab-cart button')].some(button=>/كاش|نقد/.test(button.textContent||''))
  }));
  check('cart, free add-on, priority, fulfillment and cash UI',
    cart.badge==='1' && cart.containsFreeAddon && cart.priorityButtons>=3 &&
    cart.fulfillmentButtons>=3 && cart.cashVisible,JSON.stringify(cart));

  const orderControls = await page.evaluate(()=>{
    window.aseelChooseFulfillment55?.('local');
    window.aseelChoosePriority55?.('urgent');
    const localSelected=document.querySelector('#r7-order-fulfillment-buttons [data-fulfillment="local"]')?.getAttribute('aria-pressed')==='true';
    const urgentSelected=document.querySelector('#r7-order-priority-buttons [data-priority="urgent"]')?.getAttribute('aria-pressed')==='true';
    window.aseelChooseFulfillment55?.('delivery');
    window.aseelChoosePriority55?.('normal');
    return {
      localSelected,urgentSelected,
      deliveryFeeVisible:!document.getElementById('r7-delivery-fee-wrap')?.hidden,
      deliveryWarning:(document.getElementById('r7-delivery-fee-warning')?.innerText||'').trim()
    };
  });
  check('order type and priority selection controls respond',
    orderControls.localSelected && orderControls.urgentSelected &&
    orderControls.deliveryFeeVisible && orderControls.deliveryWarning.length>0,
    JSON.stringify(orderControls));
  await page.locator('#r7-order-delivery-fee').fill('35');
  await page.waitForFunction(()=>document.getElementById('r7-order-delivery-fee-preview-value')?.textContent.trim()==='35',null,{timeout:3000});
  const feePreview=await page.evaluate(()=>({input:document.getElementById('r7-order-delivery-fee')?.value||'',preview:document.getElementById('r7-order-delivery-fee-preview-value')?.textContent.trim()||'',visible:getComputedStyle(document.getElementById('r7-order-delivery-fee-preview')).display!=='none'}));
  check('delivery fee amount updates immediately while typing',feePreview.input==='35'&&feePreview.preview==='35'&&feePreview.visible,JSON.stringify(feePreview));


  console.log('Cart checks passed; checking Android Back routing.');
  const backBefore = await page.evaluate(()=>({
    router:window.AseelAndroidSafeInteractions?.getState?.()||null,
    activeTabs:[...document.querySelectorAll('.tab-section.active')].map(node=>node.id),
    overlays:[...document.querySelectorAll('[role="dialog"],[aria-modal="true"],#privacy-policy-modal,#v22-item-modal,#exit-app-modal')].filter(node=>{
      const style=getComputedStyle(node);
      return !node.hidden && !node.classList.contains('hidden') && style.display!=='none' && style.visibility!=='hidden' && style.opacity!=='0';
    }).map(node=>({id:node.id,position:getComputedStyle(node).position,z:getComputedStyle(node).zIndex})),
    customizerClass:document.getElementById('v22-item-modal')?.className||'',
    sidebar:document.getElementById('sidebar')?.className||''
  }));
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('aseel:android-back')));
  await page.waitForTimeout(180);
  const backAfter = await page.evaluate(()=>({
    router:window.AseelAndroidSafeInteractions?.getState?.()||null,
    activeTabs:[...document.querySelectorAll('.tab-section.active')].map(node=>node.id),
    menuActive:document.getElementById('tab-menu')?.classList.contains('active')===true
  }));
  check('Android Back returns from cart to the previous menu tab',
    backAfter.menuActive,JSON.stringify({before:backBefore,after:backAfter}));

  await page.locator('#bnav-home').click({timeout:5000});
  await page.waitForFunction(()=>document.getElementById('tab-home')?.classList.contains('active'),null,{timeout:5000});
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('aseel:android-back')));
  await page.waitForFunction(()=>getComputedStyle(document.getElementById('exit-app-modal')).display!=='none',null,{timeout:5000});
  check('Android Back on home displays exit confirmation',
    await page.evaluate(()=>getComputedStyle(document.getElementById('exit-app-modal')).display==='flex'));

  await page.evaluate(()=>window.confirmLeaveApp());
  await page.waitForFunction(()=>window.__ASEEL_NATIVE_TEST__?.exitCalls===1,null,{timeout:5000});
  check('confirmed Android exit calls native bridge',
    await page.evaluate(()=>window.__ASEEL_NATIVE_TEST__.exitCalls===1));

  const longTasks = await page.evaluate(()=>window.__ASEEL_LONG_TASKS__||[]);
  check('tap/navigation flow has no blocking long UI task over one second',
    longTasks.every(task=>task.duration<1000),
    JSON.stringify(longTasks.filter(task=>task.duration>=1000).slice(0,6)));

  console.log('Exit confirmation and native exit bridge passed; reloading to verify persistence.');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.getElementById('tab-home')?.classList.contains('active'),null,{timeout:8000});
  const relaunch = await page.evaluate(()=>({
    consent:window.extra21HasConsent?.()===true,
    policyVisible:getComputedStyle(document.getElementById('privacy-policy-modal')).display!=='none',
    homeActive:document.getElementById('tab-home')?.classList.contains('active'),
    cards:document.querySelectorAll('#home-items-grid > *').length,
    screenSecurityAvailable:window.AseelNativeScreenSecurity?.available===true,
    updaterAvailable:window.AseelAndroidUpdater?.available?.()===true
  }));
  check('relaunch preserves consent and native service registration',
    relaunch.consent && !relaunch.policyVisible && relaunch.homeActive && relaunch.cards>0 &&
    relaunch.screenSecurityAvailable && relaunch.updaterAvailable,JSON.stringify(relaunch));

  if(pageErrors.length) fail('uncaught browser exceptions: '+pageErrors.join('\n'));
  if(fatalConsole.length) fail('fatal browser console errors: '+fatalConsole.join('\n'));

  console.log('All mobile UI smoke tests passed.');
  console.log(JSON.stringify({ok:true,checks,summary:{homeCards:home.cards,menuCards:menu.cards,
    customizerOptions:customizer.freeOptions,addonObserverMutations:churn,cartBadge:cart.badge,
    preservedConsent:relaunch.consent,pageErrors:pageErrors.length}},null,2));
} finally {
  if (browser) {
    await Promise.race([
      browser.close().catch(()=>{}),
      new Promise(resolve=>setTimeout(resolve,8000))
    ]);
  }
  if (server?.server) {
    try {
      server.server.closeAllConnections?.();
      server.server.closeIdleConnections?.();
    } catch {}
    await Promise.race([
      new Promise(resolve=>server.server.close(resolve)),
      new Promise(resolve=>setTimeout(resolve,3000))
    ]);
  }
}
