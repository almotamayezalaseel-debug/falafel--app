/* Al-Mutamayiz Al-Aseel 55.9 — centralized loyalty settings and customer operation notices.
   No browser secrets. All balance/discount decisions are made by Supabase RPCs. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const sb=()=>window.supabaseClientV45||null;
 const DEFAULTS={earn_purchase_yer:10,earn_points:1,redeem_points_step:100,redeem_discount_yer:100,min_redeem_points:100,redemption_enabled:true,contact_phone_primary:'734620405',contact_phone_secondary:'779592211',contact_email:'almotamayizalaseel@gmail.com'};
 let cfg={...DEFAULTS}, cfgPromise=null, cloudNotices=[], noticeChannel=null, noticeUid=null, authSub=null;
 const cleanDigits=x=>String(x||'').replace(/[^0-9+]/g,'');
 const escAttr=x=>String(x??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));
 const fmt=x=>Number(x||0).toLocaleString('ar-YE',{maximumFractionDigits:2});
 const ownerReady=()=>{try{return window.v45IsCloudOwner?.()===true&&window.v21OwnerIsVerified?.()===true&&navigator.onLine;}catch(_){return false;}};
 function user(){return window.currentUser||(typeof currentUser!=='undefined'?currentUser:null);}
 async function loadConfig(force=false){
  if(cfgPromise&&!force)return cfgPromise;
  cfgPromise=(async()=>{
   const client=sb();
   if(!client?.rpc){cfg={...DEFAULTS};return cfg;}
   try{const {data,error}=await client.rpc('get_loyalty_settings_v1');if(error)throw error;
    const row=Array.isArray(data)?data[0]:data;
    if(row&&typeof row==='object')cfg={...DEFAULTS,...row};
   }catch(e){console.warn('[55.9 loyalty config]',e?.message||e);}
   return cfg;
  })();
  try{return await cfgPromise;}finally{cfgPromise=null;}
 }
 function setTerms(){
  const desc=document.querySelector('#tab-points p.text-gray-400');
  if(desc)desc.textContent=`كل ${fmt(cfg.earn_purchase_yer)} ريال شراء ناجح = ${fmt(cfg.earn_points)} نقطة | كل ${fmt(cfg.redeem_points_step)} نقطة = ${fmt(cfg.redeem_discount_yer)} ريال خصم/مكافأة.`;
  const explanation=document.querySelector('#tab-points>p.text-gray-300');
  if(explanation)explanation.textContent='تضاف النقاط بعد اكتمال الطلب واعتماده. طلب الخصم/الاستبدال لا يحجز الرصيد المخصوم نهائياً، ولا يتم الخصم إلا عند تأكيد التسليم. تظهر تحديثات العملية في إشعارات حسابك.';
  const btn=document.querySelector('#tab-points button[onclick="requestPointsRedeem()"]');
  if(btn){btn.textContent=cfg.redemption_enabled?'🎁 طلب خصم / استبدال النقاط':'طلبات استبدال النقاط متوقفة حالياً';btn.disabled=!cfg.redemption_enabled;btn.style.opacity=cfg.redemption_enabled?'1':'.55';}
 }
 function injectOwnerPanel(){
  const host=$('owner-redemptions-v21');if(!host||$('v59-owner-loyalty-panel'))return;
  const oldHeading=host.previousElementSibling;if(oldHeading&&oldHeading.tagName==='H4')oldHeading.id='owner-redemptions-heading-v59';
  const panel=document.createElement('section');panel.id='v59-owner-loyalty-panel';panel.dir='rtl';
  panel.style.cssText='margin:14px 0;padding:14px;border:1px solid #b88c25;border-radius:16px;background:linear-gradient(145deg,#10231f,#111827);color:#f8fafc;display:none';
  panel.innerHTML=`<h4 style="font-weight:1000;color:#f5d76e;font-size:14px;margin-bottom:6px">⚙️ إعدادات نقاط الولاء والخصم</h4>
   <p style="font-size:11px;color:#cbd5e1;line-height:1.8;margin-bottom:10px">تغيير هذه القيم يحكم احتساب المكافأة وطلبات الخصم الجديدة لجميع العملاء والأجهزة. لا يعدّل أرصدة النقاط أو العمليات السابقة.</p>
   <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
    <div style="grid-column:1/-1;padding:9px;border-radius:9px;background:#07131d;color:#cbd5e1;font-size:11px;line-height:1.8">طريقة اكتساب النقاط الحالية ثابتة: كل 10 ريالات من الشراء المؤهل = نقطة واحدة. هذا القسم يضبط قيمة خصم/استبدال النقاط فقط.</div>
    <label style="font-size:11px;color:#e5e7eb">كل كم نقطة للاستبدال؟<input id="v59-redeem-step" type="number" min="1" step="1" style="display:block;width:100%;padding:10px;margin-top:4px;border-radius:9px;background:#030712;border:1px solid #64748b;color:white"></label>
    <label style="font-size:11px;color:#e5e7eb">قيمة الخصم بالريال<input id="v59-redeem-value" type="number" min="0" step="0.01" style="display:block;width:100%;padding:10px;margin-top:4px;border-radius:9px;background:#030712;border:1px solid #64748b;color:white"></label>
    <label style="font-size:11px;color:#e5e7eb;grid-column:1/-1">أقل رصيد مسموح لطلب الاستبدال<input id="v59-redeem-min" type="number" min="1" step="1" style="display:block;width:100%;padding:10px;margin-top:4px;border-radius:9px;background:#030712;border:1px solid #64748b;color:white"></label>
    <label style="font-size:11px;color:#e5e7eb;grid-column:1/-1">رقم التواصل الأول<input id="v59-contact-1" type="tel" autocomplete="tel" style="display:block;width:100%;padding:10px;margin-top:4px;border-radius:9px;background:#030712;border:1px solid #64748b;color:white"></label>
    <label style="font-size:11px;color:#e5e7eb;grid-column:1/-1">رقم التواصل الثاني<input id="v59-contact-2" type="tel" autocomplete="tel" style="display:block;width:100%;padding:10px;margin-top:4px;border-radius:9px;background:#030712;border:1px solid #64748b;color:white"></label>
    <label style="font-size:11px;color:#e5e7eb;grid-column:1/-1">بريد التواصل<input id="v59-contact-email" type="email" autocomplete="email" style="display:block;width:100%;padding:10px;margin-top:4px;border-radius:9px;background:#030712;border:1px solid #64748b;color:white"></label>
   </div>
   <label style="display:flex;align-items:center;gap:9px;margin:12px 0;font-weight:900;font-size:12px;color:#fcd34d"><input id="v59-redemption-enabled" type="checkbox" style="width:19px;height:19px;accent-color:#d4af37"> تفعيل استقبال طلبات خصم / استبدال النقاط</label>
   <p id="v59-loyalty-preview" aria-live="polite" style="padding:9px;border-radius:9px;background:#07131d;color:#fde68a;font-size:11px;line-height:1.8"></p>
   <button id="v59-save-loyalty" type="button" style="width:100%;padding:12px;border-radius:11px;background:linear-gradient(90deg,#f3d36a,#c28b20);color:#111827;font-weight:1000">حفظ إعدادات النقاط والخصم لجميع العملاء</button>
   <p id="v59-loyalty-status" role="status" aria-live="polite" style="font-size:11px;color:#cbd5e1;margin-top:8px"></p>`;
  host.parentElement?.insertBefore(panel,host);
  const preview=()=>{const step=Number($('v59-redeem-step')?.value||0),value=Number($('v59-redeem-value')?.value||0),min=Number($('v59-redeem-min')?.value||0);if($('v59-loyalty-preview'))$('v59-loyalty-preview').textContent=`كل ${fmt(step)} نقطة = ${fmt(value)} ريال. الحد الأدنى ${fmt(min)} نقطة. مثال: ${fmt(step*2)} نقطة = ${fmt(value*2)} ريال.`;};
  ['v59-redeem-step','v59-redeem-value','v59-redeem-min'].forEach(id=>$(id)?.addEventListener('input',preview));
  $('v59-save-loyalty')?.addEventListener('click',saveOwnerConfig);
  preview();
 }
 function fillOwnerPanel(){
  if(!ownerReady())return;
  injectOwnerPanel();const p=$('v59-owner-loyalty-panel');if(!p)return;p.style.display='block';
  const fields={'v59-redeem-step':cfg.redeem_points_step,'v59-redeem-value':cfg.redeem_discount_yer,'v59-redeem-min':cfg.min_redeem_points,'v59-contact-1':cfg.contact_phone_primary,'v59-contact-2':cfg.contact_phone_secondary,'v59-contact-email':cfg.contact_email};
  for(const [id,val] of Object.entries(fields)){const el=$(id);if(el&&document.activeElement!==el)el.value=String(val??'');}
  if($('v59-redemption-enabled'))$('v59-redemption-enabled').checked=cfg.redemption_enabled!==false;
  $('v59-loyalty-preview')&&( $('v59-loyalty-preview').textContent=`كل ${fmt(cfg.redeem_points_step)} نقطة = ${fmt(cfg.redeem_discount_yer)} ريال. الحد الأدنى ${fmt(cfg.min_redeem_points)} نقطة.`);
 }
 async function saveOwnerConfig(){
  if(!ownerReady()){alert('تحقق من دخول المالك السحابي قبل حفظ الإعدادات.');return;}
  const status=$('v59-loyalty-status'),btn=$('v59-save-loyalty');
  const n=id=>Number($(id)?.value);
  const payload={p_earn_purchase_yer:Number(cfg.earn_purchase_yer)||10,p_earn_points:Number(cfg.earn_points)||1,p_redeem_points_step:n('v59-redeem-step'),p_redeem_discount_yer:n('v59-redeem-value'),p_min_redeem_points:n('v59-redeem-min'),p_redemption_enabled:!!$('v59-redemption-enabled')?.checked,p_contact_phone_primary:cleanDigits($('v59-contact-1')?.value),p_contact_phone_secondary:cleanDigits($('v59-contact-2')?.value),p_contact_email:String($('v59-contact-email')?.value||'').trim()};
  if(!Number.isFinite(payload.p_earn_purchase_yer)||payload.p_earn_purchase_yer<=0||!Number.isInteger(payload.p_earn_points)||payload.p_earn_points<1||!Number.isInteger(payload.p_redeem_points_step)||payload.p_redeem_points_step<1||!Number.isFinite(payload.p_redeem_discount_yer)||payload.p_redeem_discount_yer<0||!Number.isInteger(payload.p_min_redeem_points)||payload.p_min_redeem_points<payload.p_redeem_points_step||payload.p_min_redeem_points%payload.p_redeem_points_step!==0){if(status)status.textContent='راجع الأرقام: الحد الأدنى يجب أن يكون مضاعفاً لعدد نقاط الاستبدال.';return;}
  if(btn)btn.disabled=true;if(status)status.textContent='جارٍ حفظ إعدادات الولاء في السحابة…';
  try{const client=sb();const {data,error}=await client.rpc('owner_update_loyalty_settings_v1',payload);if(error)throw error;cfg={...DEFAULTS,...(Array.isArray(data)?data[0]:data)};setTerms();fillOwnerPanel();if(status)status.textContent='تم حفظ الإعدادات مركزياً. ستظهر القيم الجديدة للعملاء على أجهزتهم بعد تحديث الاتصال.';}
  catch(e){if(status)status.textContent='تعذر الحفظ: '+String(e?.message||'تحقق من صلاحية المالك واتصال السحابة.').slice(0,180);console.warn('[55.9 save loyalty]',e);}
  finally{if(btn)btn.disabled=false;}
 }
 async function notifyPush(body){try{const client=sb();if(!client?.functions?.invoke)return null;const result=await client.functions.invoke('fcm-notifications',{body});if(result?.error)console.warn('[55.9 push]',result.error.message);return result;}catch(e){console.warn('[55.9 push]',e?.message||e);return null;}}
 function installOwnerRedemptionValueDisplay(){
  const prior=window.renderOwnerRedemptionsV21;
  if(typeof prior!=='function'||prior.__v59ValueDisplay)return;
  const wrapped=function(rows){
   const result=prior.apply(this,arguments);const list=Array.isArray(rows)?rows:[];const host=$('owner-redemptions-v21');
   if(host){const pending=list.filter(x=>String(x.status||'')==='pending').length;const title=$('owner-redemptions-heading-v59');if(title)title.textContent=`طلبات خصم / استبدال النقاط — ${pending} طلب بانتظار المراجعة`;
    [...host.children].forEach((card,i)=>{const row=list[i];if(!row||card.querySelector('[data-v59-value]'))return;const detail=document.createElement('p');detail.dataset.v59Value='1';detail.className='text-emerald-300 text-xs';detail.textContent=`قيمة الخصم المحسوبة: ${fmt(row.discount_value??0)} ريال`+(row.points_redeemed?` — النقاط: ${fmt(row.points_redeemed)}`:'');const first=card.children[1]||null;if(first)first.insertAdjacentElement('afterend',detail);else card.appendChild(detail);});
   }
   return result;
  };
  wrapped.__v59ValueDisplay=true;window.renderOwnerRedemptionsV21=wrapped;
 }
 function installRpcPushBridge(){
  const prior=window.v21Rpc;if(typeof prior!=='function'||prior.__v59LoyaltyBridge)return;
  const wrapped=async function(name,args,owner){
   const key=String(name||''),id=String(args?.p_redemption_id||'');
   const result=await prior.apply(this,arguments);
   try{
    if(key==='request_points_redemption_v53'){
      const row=Array.isArray(result)?result[0]:result;
      if(row?.success&&row.redemption_id)notifyPush({action:'new_redemption',redemption_id:row.redemption_id});
    }else if(key==='owner_review_redemption_v21'){
      const row=Array.isArray(result)?result[0]:result;
      if(row?.success&&id&&['approved','rejected'].includes(String(row.status||'')))notifyPush({action:'redemption_update',redemption_id:id});
    }else if(key==='v24_deliver_points_redemption'){
      const row=Array.isArray(result)?result[0]:result;
      if(row&&row.redemption_id)notifyPush({action:'redemption_update',redemption_id:row.redemption_id});
    }
   }catch(e){console.warn('[55.9 notification bridge]',e?.message||e);}
   return result;
  };
  wrapped.__v59LoyaltyBridge=true;window.v21Rpc=wrapped;
 }
 function showContact(container,redemption){
  if(!container||container.querySelector('[data-v59-contact]'))return;
  const code=String(redemption.operation_code||redemption.id||'');
  const text=encodeURIComponent(`السلام عليكم، أستفسر عن طلب استبدال النقاط رقم ${code}. عدد النقاط: ${redemption.points_redeemed||0}.`);
  const row=document.createElement('div');row.dataset.v59Contact='1';row.style.cssText='display:flex;gap:7px;flex-wrap:wrap;margin-top:9px';
  const add=(label,href,bg)=>{const a=document.createElement('a');a.href=href;a.textContent=label;a.style.cssText=`flex:1;min-width:110px;text-align:center;text-decoration:none;padding:8px;border-radius:9px;background:${bg};color:white;font-weight:900`;a.target=href.startsWith('http')?'_blank':'_self';if(a.target==='_blank')a.rel='noopener noreferrer';row.appendChild(a);};
  add('واتساب الإدارة',`https://wa.me/967${cleanDigits(cfg.contact_phone_primary).replace(/^\+?967/,'')}?text=${text}`,'#15803d');
  add('اتصال',`tel:${cleanDigits(cfg.contact_phone_primary)}`,'#2563eb');
  add('اتصال بديل',`tel:${cleanDigits(cfg.contact_phone_secondary)}`,'#475569');
  container.appendChild(row);
 }
 function decorateRedemptions(){
  const host=$('v52-my-redemptions');if(!host)return;
  const cards=[...host.children];cards.forEach((card,i)=>{
   if(card.dataset.v59Decorated)return;
   const lines=card.querySelectorAll('p');const amount=lines[0]?.textContent||'';const codeLine=[...lines].find(x=>x.textContent.includes('رمز الطلب'))?.textContent||'';
   const code=codeLine.split(':').slice(1).join(':').trim();const match=amount.match(/([\d٠-٩]+)/);const points=match?Number(match[1].replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d))):0;
   showContact(card,{operation_code:code,points_redeemed:points||0,id:code||String(i)});card.dataset.v59Decorated='1';
  });
 }
 async function refreshPoints(){try{await window.v52RefreshCustomerPoints?.();}catch(_){} }
 async function openRedemptionModal(){
  const client=sb();if(!client?.auth?.getSession){alert('خدمة الحساب غير جاهزة.');return;}
  const {data}=await client.auth.getSession();if(!data?.session){alert('سجّل الدخول بحساب العميل أولاً.');window.switchTab?.('auth');return;}
  const u=user();if(!u||u.role!=='customer'){alert('هذه العملية متاحة لحساب العميل فقط.');return;}
  await loadConfig(true);if(!cfg.redemption_enabled){alert('طلبات استبدال النقاط متوقفة حالياً من إعدادات الإدارة.');return;}
  await refreshPoints();
  const branches=Array.isArray(window.branches)?window.branches:(Array.isArray(window.v21RemoteBranches)?window.v21RemoteBranches:[]);
  const available=branches.filter(b=>b&&b.is_active!==false&&b.active!==false);
  if(!available.length){alert('لا توجد فروع نشطة لاستلام المكافأة حالياً. تواصل مع الإدارة.');return;}
  $('v59-redemption-modal')?.remove();const box=document.createElement('div');box.id='v59-redemption-modal';box.dir='rtl';box.style.cssText='position:fixed;inset:0;z-index:19000;background:#000d;display:flex;align-items:center;justify-content:center;padding:14px';
  box.innerHTML=`<section style="width:min(100%,440px);max-height:91vh;overflow:auto;background:#111927;color:#fff;border:1px solid #d4af37;border-radius:20px;padding:17px;box-shadow:0 18px 50px #0009">
   <header style="display:flex;justify-content:space-between;align-items:center"><h3 style="font-weight:1000;color:#f5d76e;font-size:16px">طلب خصم / استبدال النقاط</h3><button id="v59-redemption-close" type="button" style="width:34px;height:34px;background:#b91c1c;border-radius:50%;font-size:20px;color:white">×</button></header>
   <p style="font-size:12px;line-height:1.9;color:#cbd5e1;margin:8px 0">كل ${fmt(cfg.redeem_points_step)} نقطة = ${fmt(cfg.redeem_discount_yer)} ريال. الحد الأدنى ${fmt(cfg.min_redeem_points)} نقطة. يعتمد الطلب من الإدارة، ولا تخصم النقاط إلا بعد تأكيد التسليم.</p>
   <label style="display:block;margin-top:10px;font-size:12px">عدد النقاط<input id="v59-redemption-points" type="number" min="${cfg.min_redeem_points}" step="${cfg.redeem_points_step}" value="${cfg.min_redeem_points}" style="width:100%;margin-top:5px;padding:11px;background:#050b15;color:#fff;border:1px solid #475569;border-radius:10px"></label>
   <p id="v59-discount-preview" style="font-size:12px;color:#fcd34d;margin-top:7px"></p>
   <label style="display:block;margin-top:10px;font-size:12px">فرع استلام الخصم / المكافأة<select id="v59-redemption-branch" style="width:100%;margin-top:5px;padding:11px;background:#050b15;color:#fff;border:1px solid #475569;border-radius:10px"></select></label>
   <label style="display:block;margin-top:10px;font-size:12px">العامل (اختياري)<select id="v59-redemption-worker" style="width:100%;margin-top:5px;padding:11px;background:#050b15;color:#fff;border:1px solid #475569;border-radius:10px"><option value="">تحديد العامل من الإدارة</option></select></label>
   <p id="v59-redemption-status" role="status" aria-live="polite" style="font-size:11px;color:#fcd34d;line-height:1.8;margin-top:8px"></p>
   <button id="v59-redemption-submit" type="button" style="width:100%;background:linear-gradient(90deg,#f6d34e,#d69a16);color:#211600;font-weight:1000;border-radius:12px;padding:12px;margin-top:8px">تأكيد طلب الخصم / الاستبدال</button>
   <div style="margin-top:12px;padding:10px;border:1px solid #334155;border-radius:12px"><p style="font-size:11px;color:#cbd5e1;margin-bottom:7px">للاستفسار عن الطلب أو التواصل مع الإدارة:</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:7px"><a href="https://wa.me/967${cleanDigits(cfg.contact_phone_primary).replace(/^\+?967/,'')}" target="_blank" rel="noopener noreferrer" style="text-align:center;background:#15803d;color:white;padding:9px;border-radius:8px;text-decoration:none;font-weight:900">واتساب</a><a href="tel:${cleanDigits(cfg.contact_phone_primary)}" style="text-align:center;background:#2563eb;color:white;padding:9px;border-radius:8px;text-decoration:none;font-weight:900">اتصال</a><a href="tel:${cleanDigits(cfg.contact_phone_secondary)}" style="text-align:center;background:#475569;color:white;padding:9px;border-radius:8px;text-decoration:none;font-weight:900">رقم بديل</a><a href="mailto:${escAttr(cfg.contact_email)}" style="text-align:center;background:#b45309;color:white;padding:9px;border-radius:8px;text-decoration:none;font-weight:900">البريد</a></div></div>
   <button id="v59-redemption-cancel" type="button" style="width:100%;background:#374151;color:#fff;border-radius:10px;padding:10px;margin-top:8px">إلغاء</button></section>`;
  document.body.appendChild(box);
  const close=()=>box.remove();$('v59-redemption-close').onclick=close;$('v59-redemption-cancel').onclick=close;
  const branchSel=$('v59-redemption-branch'),workerSel=$('v59-redemption-worker');
  available.forEach(b=>{const opt=document.createElement('option');opt.value=b.id;opt.textContent=[b.city,b.name].filter(Boolean).join(' — ')||'فرع';branchSel.appendChild(opt);});
  async function loadWorkers(){workerSel.innerHTML='<option value="">تحديد العامل من الإدارة</option>';if(!branchSel.value)return;try{const rows=await window.v21Rpc('get_redemption_workers_v52',{p_branch_id:branchSel.value},false);(Array.isArray(rows)?rows:[]).forEach(w=>{const o=document.createElement('option');o.value=w.worker_id;o.textContent=w.worker_name;workerSel.appendChild(o);});}catch(e){$('v59-redemption-status').textContent='تعذر تحميل أسماء العاملين؛ يمكن إرسال الطلب للفرع وسيحدد المسؤول العامل.';}}
  branchSel.onchange=loadWorkers;await loadWorkers();
  const updatePreview=()=>{const pts=Number($('v59-redemption-points').value||0),valid=Number.isInteger(pts)&&pts>=cfg.min_redeem_points&&pts%cfg.redeem_points_step===0;$('v59-discount-preview').textContent=valid?`القيمة المقدرة: ${fmt((pts/cfg.redeem_points_step)*cfg.redeem_discount_yer)} ريال.`:'أدخل عدداً صحيحاً يساوي الحد الأدنى أو مضاعفاً لعدد نقاط الاستبدال.';};
  $('v59-redemption-points').addEventListener('input',updatePreview);updatePreview();
  $('v59-redemption-submit').onclick=async()=>{
   const points=Number($('v59-redemption-points').value||0),branch=branchSel.value,worker=workerSel.value||null,btn=$('v59-redemption-submit'),status=$('v59-redemption-status');
   if(!Number.isInteger(points)||points<cfg.min_redeem_points||points%cfg.redeem_points_step!==0){status.textContent='عدد النقاط لا يطابق الحد الأدنى أو خطوة الاستبدال المحددة من الإدارة.';return;}
   if(!branch){status.textContent='اختر فرع الاستلام.';return;}
   btn.disabled=true;status.textContent='جارٍ تسجيل الطلب والتحقق من الرصيد في السحابة…';
   try{
    const result=await window.v21Rpc('request_points_redemption_v53',{p_points:points,p_target_branch_id:branch,p_target_worker_id:worker},false);
    const row=Array.isArray(result)?result[0]:result;if(!row?.success||!row.redemption_id||!row.operation_code)throw new Error(row?.message||row?.error||'لم يؤكد الخادم الطلب');
    status.textContent=`تم تسجيل الطلب ${row.operation_code}. القيمة ${fmt(row.discount_value)} ريال. سيخصم الرصيد فقط بعد تأكيد التسليم.`;
    await window.v52LoadMyRedemptions?.();decorateRedemptions();await refreshPoints();
    alert(`تم تسجيل طلبك بنجاح.\nرقم الطلب: ${row.operation_code}\nالقيمة: ${fmt(row.discount_value)} ريال\nستصلك إشعارات عند تغيّر حالة الطلب.`);close();
   }catch(e){const msg=String(e?.message||'');status.textContent=/not_enough_available_points/.test(msg)?'رصيدك المتاح لا يكفي بعد احتساب الطلبات المعلقة.':/redemption_disabled/.test(msg)?'طلبات الخصم متوقفة حالياً.':/points_must_match_configured_step/.test(msg)?'عدد النقاط لا يطابق إعدادات الخصم الحالية.':'تعذر تسجيل الطلب؛ لم يتم خصم أي رصيد. '+msg.slice(0,100);console.warn('[55.9 redemption request]',e);}
   finally{btn.disabled=false;}
  };
 }
 window.requestPointsRedeem=openRedemptionModal;
 async function fetchCustomerNotifications(markRead=false){
  const client=sb();if(!client?.auth?.getSession)return;
  try{
   const {data:sess}=await client.auth.getSession();const uid=sess?.session?.user?.id;if(!uid){noticeUid=null;updateBadge(0);return;}
   const {data,error}=await client.from('notifications').select('id,title,body,created_at,read_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(40);
   if(error)throw error;cloudNotices=Array.isArray(data)?data:[];
   renderCloudNotifications();
   noticeUid=uid;
   const unread=cloudNotices.filter(x=>!x.read_at).length;
   updateBadge(unread);
   if(markRead&&unread){const ids=cloudNotices.filter(x=>!x.read_at).map(x=>x.id);const stamp=new Date().toISOString();const upd=await client.from('notifications').update({read_at:stamp}).in('id',ids).eq('user_id',uid);if(upd.error)console.warn('[55.9 notifications read]',upd.error.message);else{cloudNotices=cloudNotices.map(x=>({...x,read_at:stamp}));updateBadge(0);}}
  }catch(e){console.warn('[55.9 customer notifications]',e?.message||e);}
 }
 function updateBadge(unread){const localRows=typeof notificationsDB!=='undefined'&&Array.isArray(notificationsDB)?notificationsDB:(Array.isArray(window.notificationsDB)?window.notificationsDB:[]);const total=Math.max(0,Number(unread)||0)+localRows.length;const badge=$('notif-badge');if(badge){badge.textContent=String(total);badge.hidden=!(total>0);}const bell=$('owner-notification-bell');if(bell){const active=!!(noticeUid||user());bell.hidden=!active;bell.setAttribute('aria-hidden',active?'false':'true');bell.setAttribute('aria-label','الإشعارات');bell.title='إشعارات الحساب والعمليات';}}
 function renderCloudNotifications(){
  const list=$('notif-list');if(!list)return;list.replaceChildren();
  const local=typeof notificationsDB!=='undefined'&&Array.isArray(notificationsDB)?notificationsDB:(Array.isArray(window.notificationsDB)?window.notificationsDB:[]);
  const merged=[...cloudNotices.map(x=>({title:x.title,body:x.body,created_at:x.created_at,read_at:x.read_at,cloud:true})),...local.map(x=>({title:'إشعار التطبيق',body:x.text||'',created_at:x.date||'',read_at:null,cloud:false}))].slice(0,50);
  if(!merged.length){const p=document.createElement('p');p.className='text-gray-400 text-xs';p.textContent='لا توجد إشعارات حتى الآن.';list.appendChild(p);return;}
  merged.forEach(n=>{const card=document.createElement('div');card.className='bg-black/50 border border-amber-500/30 p-3 rounded-xl space-y-1';const title=document.createElement('p');title.className='text-white font-bold';title.textContent=n.title||'إشعار';const body=document.createElement('p');body.className='text-gray-200 text-xs leading-6';body.textContent=n.body||'';const date=document.createElement('span');date.className='text-[10px] text-gray-400';date.textContent=n.created_at?new Date(n.created_at).toLocaleString('ar-YE'):'الآن';card.append(title,body,date);list.appendChild(card);});
 }
 function installNotificationUI(){
  const priorToggle=window.toggleNotificationsModal;
  if(typeof priorToggle==='function'&&!priorToggle.__v59){const wrap=function(){const r=priorToggle.apply(this,arguments);const modal=$('notif-modal');if(modal&&!modal.classList.contains('hidden'))fetchCustomerNotifications(true);return r;};wrap.__v59=true;window.toggleNotificationsModal=wrap;}
  const priorBadge=window.updateNotifBadge;
  if(typeof priorBadge==='function'&&!priorBadge.__v59){const wrap=function(){const r=priorBadge.apply(this,arguments);fetchCustomerNotifications(false);return r;};wrap.__v59=true;window.updateNotifBadge=wrap;}
  const priorApply=window.applyUserSession;
  if(typeof priorApply==='function'&&!priorApply.__v59Notifications){const wrap=function(){const r=priorApply.apply(this,arguments);setTimeout(()=>installNotificationUI(),0);return r;};wrap.__v59Notifications=true;window.applyUserSession=wrap;try{applyUserSession=wrap;}catch(_){} }
  const client=sb();if(!client?.auth?.getSession)return;
  if(!authSub&&client.auth.onAuthStateChange){const result=client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){noticeUid=null;cloudNotices=[];if(noticeChannel){try{client.removeChannel(noticeChannel);}catch(_){}noticeChannel=null;}updateBadge(0);}else if(session?.user?.id){setTimeout(()=>installNotificationUI(),0);}});authSub=result?.data?.subscription||null;}
  client.auth.getSession().then(({data})=>{const uid=data?.session?.user?.id;if(!uid){updateBadge(0);return;}if(noticeChannel&&noticeChannel.__v59Uid===uid){fetchCustomerNotifications(false);return;}if(noticeChannel){try{client.removeChannel(noticeChannel);}catch(_){}noticeChannel=null;}
    noticeChannel=client.channel('v59-customer-notifications-'+uid).on('postgres_changes',{event:'*',schema:'public',table:'notifications',filter:'user_id=eq.'+uid},()=>{fetchCustomerNotifications(false);refreshPoints();window.v52LoadMyRedemptions?.().then(decorateRedemptions);}).subscribe();
    noticeChannel.__v59Uid=uid;
  }).catch(()=>{});
  fetchCustomerNotifications(false);
  if(!window.__aseel55_9_notice_poll){window.__aseel55_9_notice_poll=true;window.setInterval(()=>{if(document.visibilityState==='visible')fetchCustomerNotifications(false);},45000);}
 }
 function boot(){
  installRpcPushBridge();installOwnerRedemptionValueDisplay();installNotificationUI();
  if(ownerReady()){loadConfig(true).then(fillOwnerPanel);}else loadConfig(true).then(setTerms);
  const panel=$('tab-owner-dashboard');if(panel&&window.MutationObserver){new MutationObserver(()=>{if(ownerReady()){loadConfig().then(fillOwnerPanel);}else{const p=$('v59-owner-loyalty-panel');if(p)p.style.display='none';}}).observe(panel,{attributes:true,attributeFilter:['class']});}
  const host=$('v52-my-redemptions');if(host&&window.MutationObserver)new MutationObserver(decorateRedemptions).observe(host,{childList:true,subtree:true});
  const priorSwitch=window.switchTab;if(typeof priorSwitch==='function'&&!priorSwitch.__v59Points){const wrap=function(tab){const r=priorSwitch.apply(this,arguments);const t=String(tab||'').replace(/^tab-/,'');if(t==='points'){loadConfig(true).then(setTerms);setTimeout(()=>{window.v52LoadMyRedemptions?.().then(decorateRedemptions);refreshPoints();},120);}if(t==='owner-dashboard')setTimeout(()=>{if(ownerReady())loadConfig(true).then(fillOwnerPanel);},160);return r;};wrap.__v59Points=true;window.switchTab=wrap;try{switchTab=wrap;}catch(_){} }
  setTimeout(()=>{loadConfig(true).then(setTerms);decorateRedemptions();if(ownerReady())fillOwnerPanel();},600);
 }
 window.v59LoadLoyaltySettings=()=>loadConfig(true);
 window.v59RefreshCustomerNotifications=()=>fetchCustomerNotifications(false);
 window.addEventListener('v45-owner-ready',()=>{loadConfig(true).then(fillOwnerPanel);});
 window.addEventListener('v46-owner-ready',()=>{loadConfig(true).then(fillOwnerPanel);});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,0),{once:true});else setTimeout(boot,0);
 window.addEventListener('pageshow',()=>{installRpcPushBridge();installOwnerRedemptionValueDisplay();installNotificationUI();});
})();
