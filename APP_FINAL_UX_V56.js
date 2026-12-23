/* Release 55.2 UX completion patch for Al-Mutamayiz Al-Aseel.
 * Local-first UI improvements; cloud writes continue through existing authenticated sync paths.
 * No schema changes, destructive bulk deletes, or new credentials.
 */
(function () {
  'use strict';
  if (window.__ASEEL_FINAL_UX_V56__) return;
  window.__ASEEL_FINAL_UX_V56__ = true;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = (v) => String(v || '').toLowerCase().replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ًٌٍَُِّْـ]/g,'').replace(/[؟?!.,،؛:]/g,' ').replace(/\s+/g,' ').trim();

  function addStyle() {
    if ($('aseel-v56-final-ux-style')) return;
    const style = document.createElement('style'); style.id = 'aseel-v56-final-ux-style';
    style.textContent = `
      /* Accessible switch controls for the general settings panel */
      #p2-general-settings .p2-toggle-row input[type=checkbox]{appearance:none!important;-webkit-appearance:none!important;position:relative!important;width:50px!important;height:29px!important;min-width:50px!important;flex:0 0 50px!important;border:1px solid #64748b!important;border-radius:999px!important;background:#334155!important;accent-color:transparent!important;cursor:pointer!important;transition:background .18s,border-color .18s!important;outline-offset:3px!important}
      #p2-general-settings .p2-toggle-row input[type=checkbox]::before{content:'';position:absolute;top:3px;right:3px;width:21px;height:21px;border-radius:50%;background:#e2e8f0;box-shadow:0 1px 4px #0008;transition:transform .18s!important}
      #p2-general-settings .p2-toggle-row input[type=checkbox]:checked{background:#2563eb!important;border-color:#60a5fa!important}
      #p2-general-settings .p2-toggle-row input[type=checkbox]:checked::before{transform:translateX(-21px);background:#fff}
      #p2-general-settings .p2-toggle-row:has(input:checked){border-color:#3b82f6!important;background:linear-gradient(120deg,#102b4e,#0b1729)!important}
      #p2-general-settings .p2-toggle-row em{color:#93c5fd!important}
      #v46-settings-nav{background:#0b1729!important;border-bottom:1px solid #3b82f6!important}
      .v46-settings-tab{background:#172b46!important;color:#dbeafe!important;border:1px solid #36577d!important;border-radius:12px!important;padding:9px 12px!important;font-weight:900!important;white-space:nowrap!important}
      .v46-settings-tab.active{background:#2563eb!important;color:#fff!important;border-color:#93c5fd!important}
      .v46-settings-section{background:linear-gradient(145deg,#11233d,#0b1422)!important;border:1px solid rgba(59,130,246,.7)!important;border-radius:16px!important;padding:14px!important;margin:12px 0!important;box-shadow:0 8px 24px #02061766!important}
      .v46-settings-section>h3{color:#bfdbfe!important;font-weight:1000!important;border-bottom:1px solid #31577f!important;padding-bottom:9px!important;margin-bottom:12px!important}
      .v46-settings-section .v45-owner-badge{background:#0b182a!important;border:1px solid #36577d!important;border-radius:12px!important;color:#e2e8f0!important;padding:11px!important;margin:8px 0!important}
      .v46-settings-section .v45-field{background:#071222!important;border:1px solid #47698e!important;color:#fff!important;border-radius:10px!important}
      .v46-settings-section .v45-btn{background:#1e3a5f!important;color:#eff6ff!important;border:1px solid #5284ba!important;border-radius:11px!important}
      .v46-settings-section .v45-btn.v45-primary{background:#2563eb!important;border-color:#60a5fa!important;color:#fff!important}
      #v40-map-box{display:grid!important;grid-template-columns:1fr!important;gap:8px!important;padding:12px!important;margin-top:9px!important;border-radius:15px!important;border:1px solid #3b82f6!important;background:linear-gradient(145deg,#0d1d32,#111827)!important}
      #v40-map-box button{min-height:43px!important;border-radius:11px!important;color:#fff!important;font-weight:900!important;padding:10px 12px!important}
      #v40-map-box input,#v40-map-box select{width:100%!important;min-height:42px!important;background:#071222!important;color:#fff!important;border:1px solid #47709a!important;border-radius:10px!important;padding:9px!important}
      #v56-location-favorites{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding-top:8px;border-top:1px solid #334155}
      #v56-location-favorites button{background:#1d4ed8!important;border:1px solid #60a5fa!important}
      #v56-location-use{background:#0f766e!important;border-color:#34d399!important}
      #v56-location-save{background:#334155!important;border-color:#94a3b8!important}
      #v40-map-send{background:#0f766e!important}
      #v40-map-state{color:#bfdbfe!important}
      #v27-platform-releases{display:block!important}
      #v27-platform-releases .v27-release-card{background:linear-gradient(145deg,#10233b,#0b1422)!important;border:1px solid #3b82f6!important;border-radius:15px!important;padding:15px!important;color:#f8fafc!important}
      #v27-platform-releases a{background:#1d4ed8!important;border:1px solid #60a5fa!important;border-radius:11px!important;color:#fff!important;padding:12px!important;font-weight:900!important}
      #p9-customer-bulk-tools button{font-size:11px;font-weight:900;border:1px solid #60a5fa}
      #owner-customers-list [data-p9-customer-select]{width:20px;height:20px;accent-color:#2563eb}
      #v56-menu-bulk-tools{background:#0b1b30;border:1px solid #3b82f6;border-radius:14px;padding:11px;margin:10px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center;color:#dbeafe}
      #v56-menu-bulk-tools button{border-radius:10px;padding:9px 12px;font-weight:900;background:#1d4ed8;color:white;border:1px solid #60a5fa}
      #v56-menu-bulk-tools button.secondary{background:#334155;border-color:#64748b}
      #owner-items-manage-list [data-v56-menu-select]{width:20px;height:20px;accent-color:#2563eb;flex:0 0 auto}
      #v56-training-import{background:#0b1b30;border:1px solid #3b82f6;border-radius:14px;padding:12px;margin-top:12px;color:#dbeafe}
      #v56-training-import textarea{width:100%;min-height:130px;background:#061222;color:#fff;border:1px solid #47698e;border-radius:10px;padding:10px;line-height:1.8}
      #v56-training-import button{background:#1d4ed8;color:#fff;border:1px solid #60a5fa;border-radius:10px;padding:10px 12px;font-weight:900}
      #v56-training-import .hint{font-size:11px;color:#bfdbfe;line-height:1.8}
      #bot-msgs img[src*="assistant-robot-gold"],#tab-bot img[src*="assistant-robot-gold"]{width:56px!important;height:56px!important;min-width:56px!important;min-height:56px!important;border-radius:50%!important;object-fit:cover!important;border:2px solid #60a5fa!important;background:#081a2f!important;padding:0!important}
      #header-robot-btn{width:46px!important;height:46px!important;min-width:46px!important;min-height:46px!important;padding:3px!important;overflow:hidden!important;border-radius:50%!important;border:2px solid #60a5fa!important}
      #header-robot-btn img{width:100%!important;height:100%!important;border-radius:50%!important;object-fit:cover!important}
      img[src*="assistant-robot-gold.png"]{border-radius:50%!important;object-fit:cover!important}
      @media(max-width:520px){#v56-location-favorites{grid-template-columns:1fr}#v56-menu-bulk-tools>*{flex:1 1 100%}}
    `;
    document.head.appendChild(style);
  }

  // Save, name and reuse a delivery location on this device; no external location service is needed.
  const FAV_KEY = 'aseel_saved_delivery_locations_v56';
  function readFavourites(){try{const v=JSON.parse(localStorage.getItem(FAV_KEY)||'[]');return Array.isArray(v)?v:[]}catch(_){return []}}
  function writeFavourites(rows){try{localStorage.setItem(FAV_KEY,JSON.stringify(rows.slice(0,12)));return true}catch(_){return false}}
  function validMapUrl(raw){try{const u=new URL(raw);return u.protocol==='https:'&&/(google\.|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(u.hostname+u.pathname)}catch(_){return false}}
  function applyCurrentLocation(url,coords,source){
    const rec={mapUrl:url,coords:coords||null,savedAt:new Date().toISOString(),source:source||'manual'};
    try{localStorage.setItem('alaseel_v39_selected_delivery_location',JSON.stringify(rec));}catch(_){}
    window.v37OrderMapUrl=url;window.v30OrderLocation=coords||null;
    const address=$('c-address');if(address){const lines=String(address.value||'').split('\n').filter(x=>!x.startsWith('موقع الخريطة:'));lines.push('موقع الخريطة: '+url);address.value=lines.join('\n');}
    const state=$('v40-map-state');if(state)state.textContent='تم حفظ الموقع المفضل على هذا الجهاز. سيُرفق ببيانات الطلب عند ضغط «تأكيد الطلب». ويمكنك حفظ مواقع مسماة لاستخدامها لاحقاً.';
    renderLocationControls();
  }
  function renderLocationControls(){
    const box=$('v40-map-box');if(!box)return;
    let holder=$('v56-location-favorites');
    if(!holder){holder=document.createElement('div');holder.id='v56-location-favorites';box.appendChild(holder);}
    const favs=readFavourites();
    holder.innerHTML=`<select id="v56-location-select" aria-label="المواقع المحفوظة"><option value="">اختر موقعاً محفوظاً…</option>${favs.map((x,i)=>`<option value="${i}">${esc(x.name)}</option>`).join('')}</select><button id="v56-location-use" type="button">استخدام الموقع المحفوظ</button><button id="v56-location-save" type="button">حفظ موقعي على هذا الجهاز</button><span style="font-size:11px;line-height:1.8;color:#bfdbfe;align-self:center">هذه المواقع محفوظة على هذا الجهاز فقط؛ اخترها لاحقاً بدلاً من إعادة تحديد الموقع.</span>`;
    $('v56-location-use')?.addEventListener('click',()=>{const idx=Number($('v56-location-select')?.value);if(!Number.isInteger(idx)||!favs[idx]){alert('اختر موقعاً محفوظاً أولاً.');return;}applyCurrentLocation(favs[idx].mapUrl,favs[idx].coords,'favourite');});
    $('v56-location-save')?.addEventListener('click',()=>{let url=String(window.v37OrderMapUrl||'').trim();let coords=window.v30OrderLocation||null;if(!validMapUrl(url)){url=String($('v40-map-paste')?.value||'').trim();if(!validMapUrl(url)){alert('حدّد الموقع أولاً، ثم اضغط «حفظ الموقع المفضل».');return;}}
      const name=String(prompt('اسم الموقع المحفوظ (مثلاً: المنزل أو العمل):','موقعي')||'').trim();if(!name)return;
      const next=readFavourites().filter(x=>norm(x.name)!==norm(name));next.unshift({name:name.slice(0,40),mapUrl:url,coords,savedAt:new Date().toISOString()});
      if(!writeFavourites(next)){alert('تعذر حفظ الموقع في مساحة الجهاز.');return;}renderLocationControls();const state=$('v40-map-state');if(state)state.textContent='تم حفظ «'+name+'» ضمن المواقع المفضلة على هذا الجهاز.';
    });
  }
  function bindMapBox(){
    const box=$('v40-map-box');if(!box)return;
    const gps=$('v40-gps');if(gps&&!gps.dataset.v56Bound){gps.dataset.v56Bound='1';gps.onclick=()=>{
      if(!navigator.geolocation||!window.isSecureContext){alert('تحديد الموقع التلقائي يحتاج رابط HTTPS وإذن الموقع. استخدم لصق رابط Google Maps.');return;}
      const state=$('v40-map-state');if(state)state.textContent='جارٍ تحديد موقعك…';
      navigator.geolocation.getCurrentPosition(pos=>{const c={latitude:+pos.coords.latitude,longitude:+pos.coords.longitude,accuracy:+(pos.coords.accuracy||0)};applyCurrentLocation(`https://maps.google.com/?q=${c.latitude},${c.longitude}`,c,'gps');},err=>{if(state)state.textContent=err?.code===1?'لم تسمح بإذن الموقع. يمكنك لصق رابط Google Maps.':'تعذر تحديد الموقع. استخدم لصق الرابط.';},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
    };}
    const send=$('v40-map-send');if(send&&!send.dataset.v56Bound){send.dataset.v56Bound='1';send.textContent='حفظ الموقع المفضل';send.onclick=()=>{const url=String($('v40-map-paste')?.value||'').trim();if(!url){alert('الصق رابط مشاركة الموقع أولاً، ثم احفظ الموقع المفضل.');return;}if(!validMapUrl(url)){alert('رابط Google Maps غير صالح. انسخ رابط المشاركة من الخرائط.');return;}applyCurrentLocation(url,null,'manual');};}
    renderLocationControls();
  }

  // The public update page offers one supported delivery channel: installable Web/PWA.
  function latestWeb(){const rows=Array.isArray(window.v27UpdateRows)?window.v27UpdateRows:[];return rows.filter(r=>String(r.app_type||'').toLowerCase()==='web'&&/^https:\/\//i.test(String(r.download_url||''))).sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0))[0]||null;}
  window.v27RenderPlatformReleases=function(){
    const host=$('v27-platform-releases');if(!host)return;
    const row=latestWeb();
    host.innerHTML=row?`<article class="v27-release-card"><h4 style="font-weight:1000;color:#bfdbfe">🌐 أحدث إصدار ويب للمتميز الأصيل</h4><p style="margin-top:8px">الإصدار: <b>${esc(row.version||'')}</b></p><p style="margin-top:6px;color:#cbd5e1;line-height:1.8">${esc(row.release_notes||'آخر إصدار من تطبيق الويب.')}</p><a href="${esc(row.download_url)}" target="_blank" rel="noopener">فتح آخر إصدار ويب</a></article>`:`<article class="v27-release-card"><h4 style="font-weight:1000;color:#bfdbfe">🌐 تطبيق ويب قابل للتثبيت</h4><p style="color:#cbd5e1;line-height:1.8;margin-top:7px">لا يوجد رابط إصدار ويب أحدث منشور حالياً. أنت تستخدم الإصدار ${esc(window.ASEEL_RELEASE?.webVersion||'الحالي')} من موقع التطبيق.</p></article>`;
  };
  window.v48RenderUpdatesPage=function(){
    const version=String(window.ASEEL_RELEASE?.webVersion||window.ASEEL_RELEASE?.version||'');
    const web=latestWeb();const badge=$('current-app-ver-badge'),current=$('update-current-v21'),latest=$('update-latest-v21'),status=$('update-status-text'),link=$('latest-release-link-v21');
    if(badge)badge.textContent='الإصدار '+version;if(current)current.textContent=version;
    if(web){if(latest)latest.textContent=String(web.version||'')+' — ويب';if(status)status.textContent='هذا تطبيق ويب واحد قابل للتثبيت من المتصفح. يتم فحص آخر إصدار ويب منشور فقط؛ لا توجد ملفات APK أو iPhone أو Windows ضمن صفحة التحديثات.';if(link){link.href=web.download_url;link.target='_blank';link.classList.remove('hidden');link.textContent='فتح آخر إصدار ويب ('+web.version+')';}}
    else{if(latest)latest.textContent='لا يوجد تحديث ويب منشور';if(status)status.textContent='الإصدار الحالي '+version+'. هذه النسخة تعمل كتطبيق ويب قابل للتثبيت من المتصفح.';if(link){link.href=location.href.split('#')[0];link.target='_self';link.classList.remove('hidden');link.textContent='فتح تطبيق الويب الحالي';}}
    window.v27RenderPlatformReleases?.();
  };
  function setupUpdates(){
    const tab=$('tab-updates');if(!tab)return;
    tab.querySelectorAll('button[onclick*="installAndroidV21"],button[onclick*="installIOSV21"]').forEach(x=>x.remove());
    const openButton=tab.querySelector('button[onclick*="openCurrentWebAppV21"]');
    if(openButton){openButton.textContent='🌐 فتح تطبيق الويب الحالي';openButton.className='w-full bg-slate-700 text-white py-3 rounded-xl font-black text-sm';}
    let install=$('v56-install-web-app');
    if(!install){install=document.createElement('button');install.id='v56-install-web-app';install.type='button';install.className='w-full bg-blue-600 text-white py-3 rounded-xl font-black text-sm';install.textContent='📲 تثبيت / إنشاء اختصار تطبيق الويب';openButton?.insertAdjacentElement('beforebegin',install)||tab.querySelector('.bg-black.border')?.appendChild(install);}
    install.onclick=()=>{const ua=navigator.userAgent||'';let msg='من قائمة المتصفح اختر «تثبيت الصفحة كتطبيق» أو «إضافة إلى الشاشة الرئيسية».';if(/iPhone|iPad|iPod/i.test(ua))msg='على آيفون: افتح الرابط في Safari، اضغط «مشاركة»، ثم «إضافة إلى الشاشة الرئيسية».';else if(/Android/i.test(ua))msg='على أندرويد: افتح الرابط في Chrome، اضغط قائمة ⋮، ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».';else msg='على الكمبيوتر: افتح قائمة Chrome أو Edge واختر «تثبيت الصفحة كتطبيق» أو «إنشاء اختصار».';alert(msg+' هذه نسخة ويب واحدة، وليست APK أو IPA.');};
    const p=tab.querySelector('#v27-platform-releases');if(p)p.style.display='block';
    window.v48RenderUpdatesPage?.();
  }

  // Make selected menu items easier to manage without deleting historical records.
  function renderBulkMenuTools(){
    const list=$('owner-items-manage-list');if(!list)return;
    let tools=$('v56-menu-bulk-tools');if(!tools){tools=document.createElement('div');tools.id='v56-menu-bulk-tools';tools.innerHTML='<b>تحديد الأصناف:</b><button type="button" id="v56-menu-select-all" class="secondary">تحديد الكل</button><button type="button" id="v56-menu-disable">إيقاف المحدد</button><button type="button" id="v56-menu-enable" class="secondary">إعادة إتاحة المحدد</button><span id="v56-menu-bulk-status" role="status" style="font-size:11px">يتم الاحتفاظ بالأصناف والطلبات السابقة؛ الحذف الفردي يبقى خاضعاً لفحص السجل.</span>';list.insertAdjacentElement('beforebegin',tools);
      $('v56-menu-select-all').onclick=()=>list.querySelectorAll('[data-v56-menu-select]').forEach(x=>x.checked=true);
      $('v56-menu-disable').onclick=()=>bulkToggleMenu(true);
      $('v56-menu-enable').onclick=()=>bulkToggleMenu(false);
    }
    list.querySelectorAll(':scope > div').forEach(card=>{
      const toggle=card.querySelector('button[onclick^="toggleItemAvailability("]');const match=(toggle?.getAttribute('onclick')||'').match(/\((\d+)\)/);if(!match)return;
      const id=match[1];if(card.querySelector('[data-v56-menu-select]'))return;
      const head=card.querySelector('.flex.items-center.gap-3')||card.firstElementChild;if(!head)return;
      const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.dataset.v56MenuSelect=id;checkbox.setAttribute('aria-label','تحديد '+(card.querySelector('h4')?.textContent||'صنف'));head.insertBefore(checkbox,head.firstChild);
    });
  }
  async function bulkToggleMenu(makeUnavailable){
    const ids=[...document.querySelectorAll('#owner-items-manage-list [data-v56-menu-select]:checked')].map(x=>x.dataset.v56MenuSelect);
    if(!ids.length){alert('حدد صنفاً واحداً على الأقل.');return;}
    if(!window.v21RequireOwner?.()){alert('تحتاج إلى تسجيل دخول المالك.');return;}
    if(!confirm((makeUnavailable?'سيتم إيقاف ':'سيتم إعادة إتاحة ')+ids.length+' صنفاً. لن تُحذف الطلبات السابقة. متابعة؟'))return;
    let ok=0,failed=0;
    for(const id of ids){try{const item=(window.appItems||[]).find(x=>String(x.id)===String(id));if(!item)throw new Error('not_found');if(!!item.isUnavailable===!!makeUnavailable){ok++;continue;}
      if(!item.cloudId)throw new Error('الصنف غير مرتبط بالسجل السحابي؛ لم نعدّه ناجحاً.');
      if(typeof window.v22ToggleItem!=='function')throw new Error('toggle_unavailable');
      const result=await window.v22ToggleItem(id);if(result===false)throw new Error('لم يؤكد مسار الحفظ تغيير الحالة.');ok++;
    }catch(e){failed++;console.warn('[V56] Bulk item action failed',id,e);}}
    $('v56-menu-bulk-status').textContent='تمت معالجة '+ok+' صنفاً، وتعذر '+failed+'. راجع أي صنف لم تتم مزامنته.';
    document.querySelectorAll('#owner-items-manage-list [data-v56-menu-select]').forEach(x=>x.checked=false);
    window.renderOwnerDashboard?.();renderBulkMenuTools();
  }

  // Bulk Q&A import: each line is: alternative question 1 / alternative question 2 | approved answer.
  function setupTrainingImport(){
    const list=$('v22-training-list');if(!list||$('v56-training-import'))return;
    const box=document.createElement('section');box.id='v56-training-import';box.innerHTML='<b style="color:#bfdbfe">📚 إضافة تدريب الروبوت دفعة واحدة</b><p class="hint">كل سطر بصيغة: سؤال بديل 1 / سؤال بديل 2 | الإجابة المعتمدة. يمكن إدخال عشرات أو مئات العبارات؛ تبقى محلياً أولاً ثم اضغط «مزامنة الجميع» لنشرها على الأجهزة.</p><textarea id="v56-training-bulk-text" placeholder="كيف تحافظون على الخصوصية؟ / كيف بياناتي محمية؟ | نستخدم البيانات اللازمة للحساب والطلبات وتشغيل خدمات التطبيق وفق سياسة الخصوصية داخل التطبيق.\nكيف أختار الطلب؟ / كيف اطلب؟ | افتح المنيو، اختر الصنف والإضافات ثم السلة وحدد نوع الاستلام والدفع."></textarea><button id="v56-training-bulk-import" type="button">استيراد الأسئلة والأجوبة</button><button id="v56-training-bulk-sync" type="button" style="margin-right:6px;background:#0f766e">مزامنة التدريب إلى السحابة</button><p id="v56-training-import-status" class="hint" role="status"></p>';
    list.insertAdjacentElement('afterend',box);
    $('v56-training-bulk-import').onclick=()=>{
      if(!window.v21RequireOwner?.()){alert('هذه الأداة للمالك فقط.');return;}
      const text=String($('v56-training-bulk-text')?.value||'');const rows=[];let bad=0;
      for(const line of text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){
        const idx=line.indexOf('|');if(idx<1){bad++;continue;}const variants=line.slice(0,idx).split(/[\/؛,،]/).map(x=>x.trim()).filter(x=>x.length>1);const answer=line.slice(idx+1).trim();if(!variants.length||answer.length<2){bad++;continue;}rows.push({question:variants.join(' | '),answer,is_active:true,cloud:false,shared:true});
      }
      if(!rows.length){alert('لم أجد سطراً صالحاً. استخدم الفاصل | بين السؤال والإجابة.');return;}
      const current=window.v31V22API?.getSharedOwnerConfig?.()||{stationOptions:[],addons:[],training:[]};
      const merged=[...(current.training||[]),...rows];
      const key=x=>norm(x.question)+'|'+norm(x.answer);const seen=new Set();const unique=merged.filter(x=>{const k=key(x);if(seen.has(k))return false;seen.add(k);return true;});
      const applied=window.v31V22API?.applySharedOwnerConfig?.({...current,training:unique});if(!applied){alert('تعذر حفظ التدريب محلياً.');return;}
      $('v56-training-bulk-text').value='';$('v56-training-import-status').textContent='تم استيراد '+rows.length+' تدريباً؛ السطور غير المكتملة: '+bad+'. التعديلات محفوظة على هذا الجهاز. اضغط مزامنة الجميع لإرسالها لبقية الأجهزة.';
    };
    $('v56-training-bulk-sync').onclick=async()=>{if(!window.v21RequireOwner?.())return;if(!navigator.onLine){alert('التدريب محفوظ محلياً؛ اتصل بالإنترنت للمزامنة.');return;}const ok=await window.v54SyncAllNow?.('all');$('v56-training-import-status').textContent=ok?'تم تأكيد المزامنة السحابية.':'لم تكتمل المزامنة. بقيت البيانات المحلية محفوظة.';};
  }

  // Built-in, verifiable help responses; item names/prices still come from the live menu/training.
  const oldSendBot=window.sendBot;
  if(typeof oldSendBot==='function'&&!oldSendBot.__v56Faq){
    const wrapped=function(){
      const input=$('bot-input'),msgs=$('bot-msgs');const raw=String(input?.value||'').trim();if(!raw)return;
      const q=norm(raw);let answer='';
      if(/خصوصيه|خصوصيت|بياناتي|بيانات العملاء|حمايه البيانات/.test(q))answer='نحترم خصوصيتك. نستخدم البيانات التي تدخلها بالقدر اللازم للحساب والطلبات والتواصل وتشغيل خدمات التطبيق، وتستطيع مراجعة سياسة الخصوصية من الإعدادات. لا تدخل كلمات مرورك أو رموز التحقق في المحادثة.';
      else if(/كاميرا|تصوير|صورتي|اذن الكاميرا/.test(q))answer='الكاميرا لا تعمل تلقائياً. يطلب التطبيق إذنها عند اختيارك ميزة تحتاج التصوير، مثل التقاط صورة أو إيصال. يمكنك رفض الإذن واختيار صورة من المعرض متى كان ذلك متاحاً.';
      else if(/اختار.*طلب|اختيار الطلب|كيف اطلب|كيف ارسل طلب|كيف الطلب/.test(q))answer='افتح المنيو واختر الصنف، ثم الإضافات والكمية، وبعدها افتح السلة واختر: محلي داخل المطعم، أو توصيل، أو سفري/استلام من الفرع. راجع الرسوم وطريقة الدفع ثم أكد الطلب.';
      else if(/رمضان|عروض رمضان/.test(q))answer='عروض وأصناف رمضان تظهر عندما تفعّلها إدارة المطعم من لوحة التحكم. إذا لم يظهر قسم رمضان حالياً، فهذا يعني أنه غير منشور للعميل في الوقت الحالي.';
      else if(/تحديث|احدث اصدار|اخر اصدار/.test(q))answer='هذا تطبيق ويب. افتح صفحة «التحديثات» واضغط «بحث عن تحديث»، أو اختر «تثبيت/إنشاء اختصار تطبيق الويب» من المتصفح. لا توجد ملفات APK أو Windows أو iPhone منفصلة في هذا الإصدار.';
      else if(/بدون انترنت|مافيش انترنت|انقطاع الانترنت|الشبكه مقطوعه/.test(q))answer='يمكنك استعراض البيانات المحفوظة مسبقاً وتجهيز السلة وحفظ الطلب على هذا الجهاز عند انقطاع الاتصال. لن يصل الطلب إلى إدارة المطعم ولن تُرسل الإشعارات أو تُحدّث السحابة حتى يعود الإنترنت. يمكنك استخدام رسالة SMS إذا كانت شبكة الهاتف وخدمة الرسائل متاحتين.';
      if(answer&&msgs){const user=document.createElement('div');user.className='bg-amber-500/25 border border-amber-500/40 p-2.5 rounded-2xl text-white text-left';user.textContent='أنت: '+raw;const bot=document.createElement('div');bot.className='bg-[#17223b] border border-blue-500/30 p-3 rounded-2xl text-blue-100 leading-relaxed';bot.textContent=answer;msgs.append(user,bot);input.value='';msgs.scrollTop=msgs.scrollHeight;return;}
      return oldSendBot.apply(this,arguments);
    };
    wrapped.__v56Faq=true;window.sendBot=wrapped;
  }

  function setupBotIcon(){document.querySelectorAll('img[src*="assistant-robot-gold.png"]').forEach(img=>{img.style.borderRadius='50%';img.style.objectFit='cover';img.style.padding='0';img.style.overflow='hidden';img.style.border=img.style.border||'2px solid #60a5fa';});}
  function setupAdminReleaseForm(){const select=$('owner-release-platform-v21');if(!select)return;select.innerHTML='<option value="web" selected>Web — إصدار الويب الحالي</option>';select.value='web';const note=select.parentElement?.querySelector('p');if(note)note.textContent='يُنشر إصدار الويب القابل للتثبيت من المتصفح فقط. لا تُدرج ملفات Android أو iPhone أو Windows غير المتاحة.';}
  function updateTextAndAbout(){
    const updates=$('tab-updates');if(updates){const title=updates.querySelector('h3');if(title)title.innerHTML='<i class="fa fa-globe"></i> التحديثات وتثبيت تطبيق الويب';const notes=updates.querySelectorAll('p');notes.forEach(p=>{if(/الإصدار الحالي يظهر تلقائياً/.test(p.textContent))p.textContent='يعرض هذا القسم إصدار الويب الحالي وآخر إصدار ويب منشور فقط.';if(/التطبيق إصدار ويب قابل للتثبيت/.test(p.textContent))p.textContent='ثبّت نسخة الويب أو أضف اختصاراً لها من المتصفح على هاتفك أو جهازك.';});}
  }

  function boot(){addStyle();setupBotIcon();bindMapBox();setupUpdates();setupAdminReleaseForm();setupTrainingImport();renderBulkMenuTools();updateTextAndAbout();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,0),{once:true});else setTimeout(boot,0);
  const mo=new MutationObserver(records=>{
    let map=false,owner=false,training=false,updates=false;
    for(const r of records){if(r.target?.closest?.('#owner-items-manage-list'))owner=true;if(r.target?.closest?.('#v22-training-list'))training=true;for(const n of r.addedNodes||[])if(n&&n.nodeType===1){if(n.id==='v40-map-box'||n.querySelector?.('#v40-map-box'))map=true;if(n.id==='owner-items-manage-list'||n.querySelector?.('#owner-items-manage-list'))owner=true;if(n.id==='v22-training-list'||n.querySelector?.('#v22-training-list'))training=true;if(n.id==='tab-updates'||n.querySelector?.('#tab-updates'))updates=true;}}
    if(map)setTimeout(bindMapBox,10);if(owner)setTimeout(renderBulkMenuTools,20);if(training)setTimeout(setupTrainingImport,20);if(updates)setTimeout(setupUpdates,20);
  });
  if(document.body)mo.observe(document.body,{childList:true,subtree:true});
  window.addEventListener('v27-releases-updated',()=>{window.v48RenderUpdatesPage?.();setupUpdates();});
  window.addEventListener('online',()=>{const status=$('v56-training-import-status');if(status)status.textContent='عاد الاتصال. التدريب غير المزامن يبقى محفوظاً ويمكن نشره من زر «مزامنة التدريب إلى السحابة».';});
})();
