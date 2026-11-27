/* V47: editable Asia/Aden store schedule, manual mode and optional branch assignment.
   The patch uses the existing app_settings(key,value) table; no schema changes. */
(function(){
'use strict';
const SB='https://cvoicturjwrzqnqufjwu.supabase.co';
const ANON='sb_publishable_5LjJ0hsfu97w_eBhwpho2g_hpY-4X4i';
const LS={config:'alaseel_v47_hours_config',mode:'alaseel_v47_hours_mode',status:'alaseel_restaurant_open_status_v40'};
const KEYS={config:'restaurant_hours_config',mode:'restaurant_hours_mode',status:'restaurant_status'};
const DAYS=[['Sat','السبت'],['Sun','الأحد'],['Mon','الاثنين'],['Tue','الثلاثاء'],['Wed','الأربعاء'],['Thu','الخميس'],['Fri','الجمعة']];
const DEFAULT={openTime:'09:00',closeTime:'22:00',days:['Sat','Sun','Mon','Tue','Wed','Thu']};
let config=read(LS.config,DEFAULT),mode=read(LS.mode,'auto'),manualOpen=read(LS.status,'open')!=='closed',cloudReady=false,dirty=false;
let lastOpen=null,ownerPanelTimer=null;
function read(k,fallback){try{const v=localStorage.getItem(k);if(v===null)return fallback;try{return JSON.parse(v);}catch(_){return v;}}catch(_){return fallback;}}
function write(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch(_){return false;}}
function token(){try{return window.v21OwnerIsVerified?.()&&window.v21OwnerToken?.()?window.v21OwnerToken():null;}catch(_){return null;}}
function isOwner(){try{return !!token()||window.currentUser?.role==='owner'||window.currentUser?.role==='مالك'||(typeof currentUser!=='undefined'&&['owner','مالك'].includes(currentUser?.role));}catch(_){return !!token();}}
function fmtTimeParts(date=new Date()){
 const p=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Aden',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
 const x={};p.forEach(v=>x[v.type]=v.value);return {day:x.weekday,minutes:Number(x.hour)*60+Number(x.minute),hour:x.hour,minute:x.minute};
}
function toMinutes(s){const m=/^(\d{2}):(\d{2})$/.exec(String(s||''));return m?Number(m[1])*60+Number(m[2]):-1;}
function calcOpen(){
 if(mode==='manual')return !!manualOpen;
 if(!config||typeof config!=='object')return !!manualOpen;
 const p=fmtTimeParts();if(!Array.isArray(config.days)||!config.days.includes(p.day))return false;
 const a=toMinutes(config.openTime),b=toMinutes(config.closeTime);return a>=0&&b>a&&p.minutes>=a&&p.minutes<b;
}
function yemenDate(v){try{return new Intl.DateTimeFormat('ar-YE',{timeZone:'Asia/Aden',dateStyle:'medium',timeStyle:'short'}).format(new Date(v||Date.now()));}catch(_){return new Date(v||Date.now()).toLocaleString('ar-YE');}}
window.v47YemenDate=yemenDate;
function paint(){
 const open=calcOpen();lastOpen=open;
 try{localStorage.setItem(LS.status,open?'open':'closed');}catch(_){}
 const banner=document.getElementById('v40-restaurant-status');
 if(banner){banner.classList.toggle('is-open',open);banner.classList.toggle('is-closed',!open);banner.textContent=open?'🟢 المطعم مفتوح الآن':'🔴 المطعم مغلق حالياً';banner.title=mode==='auto'?'حالة المتجر حسب جدول الدوام بتوقيت صنعاء':'حالة المتجر يحددها المالك يدوياً';}
 const old=document.getElementById('v40-owner-toggle');if(old){old.classList.toggle('is-closed',!open);old.textContent=open?'المطعم مفتوح الآن':'المطعم مغلق';old.style.display='none';}
 document.documentElement.dataset.v47StoreOpen=open?'1':'0';
 const submit=document.getElementById('v41-submit-order');if(submit){if(!open){if(!submit.dataset.v47OriginalText)submit.dataset.v47OriginalText=submit.textContent||'إتمام الطلب';submit.disabled=true;submit.textContent='الطلبات متوقفة حالياً';}else if(submit.dataset.v47OriginalText){submit.disabled=false;submit.textContent=submit.dataset.v47OriginalText;delete submit.dataset.v47OriginalText;}}
 return open;
}
async function cloudRead(){
 if(dirty)return;
 try{
  const url=SB+'/rest/v1/app_settings?key=in.('+Object.values(KEYS).join(',')+')&select=key,value';
  const r=await fetch(url,{headers:{apikey:ANON},cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);
  const rows=await r.json();if(!Array.isArray(rows))return;
  for(const row of rows){
   if(row.key===KEYS.config){let v=row.value;try{if(typeof v==='string')v=JSON.parse(v);}catch(_){}if(v&&typeof v==='object'&&Array.isArray(v.days)&&typeof v.openTime==='string'&&typeof v.closeTime==='string'){config=v;write(LS.config,config);}}
   if(row.key===KEYS.mode){mode=String(row.value||'auto')==='manual'?'manual':'auto';write(LS.mode,mode);}
   if(row.key===KEYS.status){manualOpen=['open','true','1'].includes(String(row.value).toLowerCase());write(LS.status,manualOpen?'open':'closed');}
  }
  cloudReady=true;paint();renderOwnerPanel();
 }catch(e){cloudReady=false;console.warn('V47 store settings remain local until app_settings read policy is enabled.',e?.message||e);}
}
async function cloudUpsert(rows){
 const t=token();if(!t)throw new Error('يلزم تسجيل دخول المالك السحابي لحفظ الإعدادات على جميع الأجهزة.');
 const r=await fetch(SB+'/rest/v1/app_settings?on_conflict=key',{method:'POST',headers:{apikey:ANON,Authorization:'Bearer '+t,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(rows),cache:'no-store'});
 if(!r.ok){const txt=await r.text();throw new Error(txt||('HTTP '+r.status));}
}
async function cloudDeleteConfig(){
 const t=token();if(!t)throw new Error('يلزم تسجيل دخول المالك السحابي لحذف إعداد الجدول من السحابة.');
 const r=await fetch(SB+'/rest/v1/app_settings?key=eq.'+encodeURIComponent(KEYS.config),{method:'DELETE',headers:{apikey:ANON,Authorization:'Bearer '+t,Prefer:'return=minimal'},cache:'no-store'});
 if(!r.ok){const txt=await r.text();throw new Error(txt||('HTTP '+r.status));}
}
function makePanel(){
 const host=document.getElementById('tab-owner-dashboard');if(!host)return null;
 let panel=document.getElementById('v47-hours-panel');if(panel)return panel;
 panel=document.createElement('section');panel.id='v47-hours-panel';panel.dir='rtl';panel.style.cssText='margin:12px 0;padding:15px;border:1px solid rgba(212,175,55,.65);border-radius:16px;background:linear-gradient(145deg,#111827,#090d16);color:#f8fafc;box-shadow:0 8px 24px #0005';
 panel.innerHTML=`<h3 style="margin:0 0 7px;color:#f5d76e;font-size:16px;font-weight:1000">🕒 أوقات عمل المتجر</h3>
 <p id="v47-hours-status" style="font-size:12px;line-height:1.9;color:#cbd5e1;margin:0 0 10px">يتم تحديد حالة المتجر حسب الإعدادات.</p>
 <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px;background:#0b1220;border:1px solid #334155;border-radius:12px;margin-bottom:10px"><label for="v47-auto-mode" style="font-weight:900;font-size:13px">التشغيل التلقائي للدوام</label><input id="v47-auto-mode" type="checkbox" style="width:22px;height:22px;accent-color:#d4af37"></div>
 <div id="v47-auto-settings" style="display:grid;gap:10px">
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><label style="font-size:11px;color:#cbd5e1">وقت الفتح<input id="v47-open-time" type="time" value="09:00" style="display:block;width:100%;margin-top:5px;padding:10px;border-radius:9px;background:#050b15;border:1px solid #475569;color:white"></label><label style="font-size:11px;color:#cbd5e1">وقت الإغلاق<input id="v47-close-time" type="time" value="22:00" style="display:block;width:100%;margin-top:5px;padding:10px;border-radius:9px;background:#050b15;border:1px solid #475569;color:white"></label></div>
  <div><b style="font-size:12px;color:#f5d76e">أيام العمل</b><div id="v47-days" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin-top:7px">${DAYS.map(([id,label])=>`<label style="display:flex;align-items:center;gap:7px;padding:7px;border-radius:8px;background:#111c2d;font-size:12px"><input type="checkbox" value="${id}" data-v47-day style="accent-color:#d4af37;width:17px;height:17px">${label}</label>`).join('')}</div></div>
  <button type="button" id="v47-save-hours" style="background:#d4af37;color:#111827;border:1px solid #f8d878;border-radius:10px;padding:11px;font-weight:1000">حفظ وتطبيق جدول الدوام</button>
  <button type="button" id="v47-delete-hours" style="background:#7f1d1d;color:#fff;border:1px solid #ef4444;border-radius:10px;padding:10px;font-weight:900">حذف جدول الدوام نهائياً والتحول للتحكم اليدوي</button>
 </div>
 <div id="v47-manual-controls" style="display:none;gap:8px;margin-top:10px"><p style="font-size:12px;color:#fcd34d">التشغيل التلقائي متوقف. تحكم بحالة المتجر يدوياً من هنا.</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button type="button" id="v47-open-now" style="background:#166534;color:white;border-radius:10px;padding:11px;font-weight:900">فتح المتجر الآن</button><button type="button" id="v47-close-now" style="background:#991b1b;color:white;border-radius:10px;padding:11px;font-weight:900">إغلاق المتجر الآن</button></div><button type="button" id="v47-recreate-hours" style="background:#334155;color:#fff;border-radius:10px;padding:9px;font-weight:800">إنشاء جدول تلقائي جديد</button></div>
 <p id="v47-hours-result" aria-live="polite" style="font-size:11px;line-height:1.8;color:#fcd34d;margin:9px 0 0"></p>`;
 host.insertBefore(panel,host.firstChild);
 panel.addEventListener('click',handlePanelClick);panel.addEventListener('change',handlePanelChange);
 return panel;
}
function renderOwnerPanel(){
 const p=makePanel();if(!p)return;
 const allowed=isOwner();p.style.display=allowed?'block':'none';if(!allowed)return;
 const auto=p.querySelector('#v47-auto-mode'),wrap=p.querySelector('#v47-auto-settings'),manual=p.querySelector('#v47-manual-controls');
 if(auto)auto.checked=mode==='auto';
 if(wrap)wrap.style.display=config?'grid':'none';
 if(manual)manual.style.display=mode==='manual'?'grid':'none';
 const op=p.querySelector('#v47-open-time'),cl=p.querySelector('#v47-close-time');if(op)op.value=config?.openTime||DEFAULT.openTime;if(cl)cl.value=config?.closeTime||DEFAULT.closeTime;
 p.querySelectorAll('[data-v47-day]').forEach(x=>x.checked=!!(config?.days||[]).includes(x.value));
 const status=p.querySelector('#v47-hours-status');if(status){const state=paint();const next=(state?'المتجر مفتوح الآن':'المتجر مغلق حالياً')+' · '+(mode==='auto'?(config?'حسب جدول الدوام بتوقيت صنعاء (UTC+3)':'لا يوجد جدول تلقائي محفوظ'):'التحكم اليدوي بواسطة المالك')+(cloudReady?' · تمت قراءة الإعدادات السحابية':' · الإعدادات المحلية على هذا الجهاز');if(status.textContent!==next)status.textContent=next;}
 const del=p.querySelector('#v47-delete-hours');if(del)del.disabled=!config;
 const recreate=p.querySelector('#v47-recreate-hours');if(recreate)recreate.style.display=config?'none':'block';
}
function setResult(s){const el=document.getElementById('v47-hours-result');if(el)el.textContent=s;}
async function handlePanelChange(e){
 if(e.target?.id==='v47-auto-mode'){
  if(!isOwner()){e.target.checked=mode==='auto';return;}
  if(e.target.checked){if(!config){e.target.checked=false;setResult('لا يوجد جدول محفوظ. اضغط «إنشاء جدول تلقائي جديد» أولاً.');return;}mode='auto';}
  else{manualOpen=paint();mode='manual';}
  write(LS.mode,mode);write(LS.status,manualOpen?'open':'closed');dirty=true;paint();renderOwnerPanel();
  try{await cloudUpsert([{key:KEYS.mode,value:mode},{key:KEYS.status,value:manualOpen?'open':'closed'}]);dirty=false;cloudReady=true;setResult('تم حفظ وضع التحكم في السحابة.');}
  catch(err){setResult('تم الحفظ على هذا الجهاز فقط. تعذر الحفظ السحابي: '+err.message);}
 }
}
async function handlePanelClick(e){
 const id=e.target?.id;if(!id)return;if(!isOwner()){alert('هذا الإعداد متاح للمالك فقط.');return;}
 if(id==='v47-save-hours'){
  const openTime=document.getElementById('v47-open-time')?.value,closeTime=document.getElementById('v47-close-time')?.value,days=[...document.querySelectorAll('[data-v47-day]:checked')].map(x=>x.value);
  if(toMinutes(openTime)<0||toMinutes(closeTime)<=toMinutes(openTime)){setResult('وقت الإغلاق يجب أن يكون بعد وقت الفتح في اليوم نفسه.');return;}
  if(!days.length){setResult('اختر يوماً واحداً على الأقل.');return;}
  config={openTime,closeTime,days};mode='auto';write(LS.config,config);write(LS.mode,mode);dirty=true;paint();renderOwnerPanel();
  try{await cloudUpsert([{key:KEYS.config,value:JSON.stringify(config)},{key:KEYS.mode,value:'auto'}]);cloudReady=true;dirty=false;setResult('تم حفظ الجدول وتفعيله في السحابة.');}
  catch(err){setResult('تم تطبيق الجدول على هذا الجهاز. لم تتم مزامنته سحابياً: '+err.message);}
 }
 if(id==='v47-delete-hours'){
  if(!confirm('سيُحذف جدول الدوام التلقائي نهائياً، وسيتحول المتجر إلى التحكم اليدوي. هل تريد المتابعة؟'))return;
  manualOpen=paint();config=null;mode='manual';try{localStorage.removeItem(LS.config);}catch(_){}write(LS.mode,'manual');write(LS.status,manualOpen?'open':'closed');dirty=true;paint();renderOwnerPanel();
  try{await cloudDeleteConfig();await cloudUpsert([{key:KEYS.mode,value:'manual'},{key:KEYS.status,value:manualOpen?'open':'closed'}]);cloudReady=true;dirty=false;setResult('تم حذف جدول الدوام من السحابة والتحول للتحكم اليدوي.');}
  catch(err){setResult('حُذف الجدول محلياً وتحول المتجر إلى اليدوي على هذا الجهاز. تعذر تأكيد الحذف السحابي: '+err.message);}
 }
 if(id==='v47-open-now'||id==='v47-close-now'){
  manualOpen=id==='v47-open-now';mode='manual';write(LS.mode,mode);write(LS.status,manualOpen?'open':'closed');dirty=true;paint();renderOwnerPanel();
  try{await cloudUpsert([{key:KEYS.mode,value:'manual'},{key:KEYS.status,value:manualOpen?'open':'closed'}]);cloudReady=true;dirty=false;setResult('تم تحديث حالة المتجر وحفظها سحابياً.');}
  catch(err){setResult('تم تحديث الحالة على هذا الجهاز فقط. تعذر الحفظ السحابي: '+err.message);}
 }
 if(id==='v47-recreate-hours'){
  config={...DEFAULT,days:[...DEFAULT.days]};mode='auto';write(LS.config,config);write(LS.mode,mode);dirty=true;paint();renderOwnerPanel();setResult('تم إنشاء جدول افتراضي قابل للتعديل. اضغط حفظ وتطبيق جدول الدوام لتثبيته.');
 }
}
function blockClosedCheckout(){
 const original=window.confirmOrderV21;if(typeof original==='function'&&!original.__v47StoreGate){
  const wrapped=function(){if(!paint()){alert('المطعم مغلق حالياً، يمكنك تصفح القائمة وإرسال طلبك عند عودة ساعات العمل.');return;}return original.apply(this,arguments);};wrapped.__v47StoreGate=true;window.confirmOrderV21=wrapped;
 }
}
function patchOldToggle(){const btn=document.getElementById('v40-owner-toggle');if(!btn||btn.dataset.v47Bound)return;btn.dataset.v47Bound='1';btn.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();renderOwnerPanel();document.getElementById('v47-hours-panel')?.scrollIntoView({behavior:'smooth',block:'start'});},true);}
function patchBranchSelector(){
 const sel=document.getElementById('checkout-branch-v21');if(!sel)return;
 sel.removeAttribute('required');
 const first=sel.querySelector('option[value=""]');if(first)first.textContent='اتركه فارغاً لتعيين الفرع من الإدارة';
}
function patchOwnerOrders(){
 if(typeof window.renderOwnerLists!=='function'||window.renderOwnerLists.__v47)return;
 const old=window.renderOwnerLists;
 const wrapped=function(){const out=old.apply(this,arguments);try{
  const host=document.getElementById('v22-orders-list');if(!host||typeof ordersDB==='undefined')return out;
  const unassigned=ordersDB.filter(o=>!o.branchId&&!o.branch_id&&o.status!=='cancelled');
  const opts=[...document.querySelectorAll('#checkout-branch-v21 option[value]')].filter(x=>x.value).map(x=>({id:x.value,name:x.textContent.trim()}));
  const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let block=document.getElementById('v47-unassigned-orders');if(!block){block=document.createElement('section');block.id='v47-unassigned-orders';host.appendChild(block);}
  block.innerHTML=`<section style="margin:12px 0;padding:12px;border:1px solid #d4af37;border-radius:13px;background:#111827"><h4 style="font-weight:900;color:#f5d76e">📥 طلبات بانتظار تعيين فرع (${unassigned.length})</h4>${unassigned.slice(0,60).map(o=>`<div style="padding:9px 0;border-bottom:1px solid #334155"><b>${safe(o.customerName||o.customer_name||'عميل')} — ${Number(o.total)||0} ريال</b><small style="display:block;color:#cbd5e1;margin:4px 0">${safe(o.itemsSummary||'')} · ${safe(o.statusArabic||o.status||'جديد')} · ${safe(yemenDate(o.createdAt||o.created_at))}</small><div style="display:flex;gap:7px"><select id="v47-branch-${safe(o.id)}" style="min-width:0;flex:1;background:#050b15;color:white;border:1px solid #475569;border-radius:8px;padding:8px">${opts.map(b=>`<option value="${safe(b.id)}">${safe(b.name)}</option>`).join('')}</select><button type="button" onclick="v47AssignOrderBranch('${safe(o.id)}',document.getElementById('v47-branch-${safe(o.id)}').value)" style="background:#d4af37;color:#111827;padding:8px 10px;border-radius:8px;font-weight:900">تعيين الفرع</button></div></div>`).join('')||'<p style="font-size:11px;color:#94a3b8">لا توجد طلبات بانتظار تعيين الفرع.</p>'}</section>`;
 }catch(err){console.warn('V47 unassigned order display',err);}return out;};wrapped.__v47=true;window.renderOwnerLists=wrapped;try{renderOwnerLists=wrapped;}catch(_){}
 }
window.v47AssignOrderBranch=async function(orderId,branchId){
 try{
  if(!isOwner()){alert('تعيين الفرع متاح للمالك فقط.');return;}
  if(!branchId){alert('اختر الفرع أولاً.');return;}
  if(typeof ordersDB==='undefined')throw new Error('تعذر الوصول إلى قائمة الطلبات المحلية.');
  const order=ordersDB.find(x=>String(x.id)===String(orderId));if(!order)throw new Error('لم يتم العثور على الطلب.');
  const option=[...document.querySelectorAll('#checkout-branch-v21 option')].find(x=>x.value===branchId);const name=option?.textContent?.trim()||'الفرع المحدد';
  order.branchId=branchId;order.branch_id=branchId;order.branchName=name;order.branch_name=name;
  if(Array.isArray(order.items))order.items.forEach(x=>{x.branch_id=branchId;x.branch_name=name;});
  localStorage.setItem('almutamayiz_orders_v13',JSON.stringify(ordersDB));try{localStorage.setItem('alaseel_orders_backup_v31',JSON.stringify(ordersDB));}catch(_){}
  if(order.syncState==='synced'||order.fromCloud){
   const t=token();if(!t)throw new Error('تم تعيين الفرع محلياً، لكن يلزم دخول المالك السحابي لتحديث الطلب في السحابة.');
   const code=order.orderNum||order.order_code||order.cloudOrderNumber;if(!code)throw new Error('تم تعيين الفرع محلياً، لكن رقم الطلب السحابي غير متوفر لتحديثه هناك.');
   const url=SB+'/rest/v1/orders?order_code=eq.'+encodeURIComponent(String(code));
   const r=await fetch(url,{method:'PATCH',headers:{apikey:ANON,Authorization:'Bearer '+t,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({branch_id:branchId}),cache:'no-store'});if(!r.ok)throw new Error('تعذر تحديث الفرع في السحابة (HTTP '+r.status+').');
  }
  window.renderOwnerLists?.();window.renderOwnerOrdersPanelV21?.();alert('تم تعيين الطلب إلى '+name+'.');
 }catch(e){alert(e.message||'تعذر تعيين الفرع.');}
};
function boot(){
 patchBranchSelector();patchOldToggle();blockClosedCheckout();renderOwnerPanel();patchOwnerOrders();paint();
 if(!ownerPanelTimer)ownerPanelTimer=setInterval(()=>{patchBranchSelector();patchOldToggle();blockClosedCheckout();renderOwnerPanel();patchOwnerOrders();paint();},1500);
 cloudRead();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
window.addEventListener('load',()=>{renderOwnerPanel();patchOwnerOrders();patchBranchSelector();});
const priorSwitch=window.switchTab;if(typeof priorSwitch==='function'&&!priorSwitch.__v47HoursWrap){const sw=function(){const out=priorSwitch.apply(this,arguments);setTimeout(()=>{patchBranchSelector();patchOldToggle();blockClosedCheckout();renderOwnerPanel();patchOwnerOrders();},120);return out;};sw.__v47HoursWrap=true;window.switchTab=sw;}
document.addEventListener('v46-owner-ready',()=>{setTimeout(()=>{renderOwnerPanel();patchOldToggle();},100);});
setInterval(()=>{patchBranchSelector();patchOldToggle();blockClosedCheckout();patchOwnerOrders();if(isOwner())renderOwnerPanel();paint();},2500);
window.addEventListener('focus',paint);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){paint();cloudRead();}});
})();
