/* V57 shared cloud synchronization.
   Local edits stay queued; verified cloud owners auto-flush after a debounce.
   Customers refresh shared menus/content/settings on resume and every 45s while foregrounded. */
(function installAseelSharedCloudSyncV57(root,doc){
 'use strict';
 if(!root||!doc||root.AseelSharedCloudSyncV57?.installed)return;
 const VERSION='55.16.0',POLL_INTERVAL=45000,DEBOUNCE=900,MIN_REFRESH_GAP=35000;
 const QUEUE_KEY='alaseel_offline_sync_queue_v45';
 const BASELINE_KEY='alaseel_offline_menu_baseline_v45';
 const QUEUE_KEYS=new Set([
  QUEUE_KEY,'alaseel_v46_content_pending','alaseel_v54_shared_settings_pending',
  'alaseel_v54_shared_datasets_pending','alaseel_v47_hours_pending','alaseel_v45_profile_name_pending'
 ]);
 const TRACKED_KEYS=new Set([
  ...QUEUE_KEYS,'almutamayiz_items_v16','almutamayiz_branches_v22',
  'almutamayiz_station_catalog_v22','almutamayiz_addons_v22','almutamayiz_bot_training_v22',
  'alaseel_v47_hours_config','alaseel_v47_hours_mode','alaseel_restaurant_open_status_v40'
 ]);
 let ownerTimer=null,ownerFlight=null,refreshFlight=null,refreshInProgress=false;
 let lastRefreshAt=0,lastOwnerSyncAt=0,lastOwnerResult=null,ownerAttempts=0,refreshAttempts=0,lastRefreshDiagnostics=null;
 function read(key,fallback=null){
  try{const raw=root.localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);}
  catch(_){return fallback;}
 }
 function count(value){
  if(value===true)return 1;
  if(Array.isArray(value))return value.length;
  if(value&&typeof value==='object')return Object.keys(value).length;
  return 0;
 }
 function ownerVerified(){
  try{
   return root.navigator?.onLine!==false&&root.v45IsCloudOwner?.()===true&&
    root.v21OwnerIsVerified?.()===true&&!!root.v21OwnerToken?.()&&
    root.v45OfflineOwnerMode!==true&&root.sessionStorage?.getItem('v45_offline_owner_active')!=='1';
  }catch(_){return false;}
 }
 function backgroundCloudPaused(){
  try{return typeof root.v45ShouldPauseBackgroundCloud==='function'&&root.v45ShouldPauseBackgroundCloud()===true;}
  catch(_){return true;}
 }
 function menuDeltaState(){
  if(!ownerVerified())return {pending:false,known:true,reason:'not-owner'};
  const queue=read(QUEUE_KEY,{});
  if(queue?.almutamayiz_items_v16)return {pending:true,known:true,reason:'offline-menu-queue'};
  const baseline=read(BASELINE_KEY,null);
  // A first owner session has no baseline yet; without a queued menu write,
  // allow the authoritative cloud snapshot to load and establish that baseline.
  if(!baseline||typeof baseline!=='object'||Array.isArray(baseline)){
   const queued=!!queue?.almutamayiz_items_v16;
   return {pending:queued,known:!queued,reason:queued?'offline-menu-queue':'baseline-initialize'};
  }
  const items=Array.isArray(root.appItems)?root.appItems:[];
  const ids=new Set(items.map(item=>String(item.id)));
  for(const item of items){
   const before=baseline[String(item.id)];
   if(!before)return {pending:true,known:true,reason:'new-local-item'};
   const image=String(item.img||'').startsWith('data:image/')?'__local_image__':String(item.img||'');
   if(before.name!==item.name||Number(before.price)!==Number(item.price)||
      before.category!==item.category||before.description!==item.description||
      !!before.isUnavailable!==!!item.isUnavailable||(before.img||'')!==image){
    return {pending:true,known:true,reason:'local-menu-delta'};
   }
  }
  if(Object.keys(baseline).some(id=>!ids.has(String(id))))return {pending:true,known:true,reason:'local-menu-removal'};
  return {pending:false,known:true,reason:'clean'};
 }
 function saveMenuBaseline(){
  if(!Array.isArray(root.appItems))return false;
  const snapshot={};
  for(const item of root.appItems){
   snapshot[String(item.id)]={
    cloudId:item.cloudId||null,name:item.name,price:item.price,category:item.category,
    description:item.description,isUnavailable:!!item.isUnavailable,
    img:String(item.img||'').startsWith('data:image/')?'__local_image__':String(item.img||'')
   };
  }
  try{root.localStorage.setItem(BASELINE_KEY,JSON.stringify(snapshot));return true;}catch(_){return false;}
 }
 function pendingCount(){
  let n=0;for(const key of QUEUE_KEYS)n+=count(read(key,null));
  const menu=menuDeltaState();
  const queue=read(QUEUE_KEY,{});
  if(menu.pending&&!queue?.almutamayiz_items_v16)n++;
  return n;
 }
 function mergeRemoteMenuItem(local,remote,preserveLocal=false){
  const merged={...local,cloudId:String(remote?.id??local?.cloudId??'')};
  if(preserveLocal||!remote)return merged;
  if(remote.name!==null&&remote.name!==undefined&&String(remote.name).trim())merged.name=String(remote.name);
  if(remote.description!==null&&remote.description!==undefined)merged.description=String(remote.description);
  if(remote.category!==null&&remote.category!==undefined)merged.category=String(remote.category);
  if(typeof remote.image==='string')merged.img=remote.image.trim();
  if(remote.price!==null&&remote.price!==undefined&&remote.price!==''){
   const price=Number(remote.price);
   if(Number.isFinite(price)){merged.baseCloudPrice=price;merged.price=price;}
  }
  if(typeof remote.available==='boolean'){
   merged.cloudAvailable=remote.available;
   merged.isUnavailable=!remote.available;
  }else merged.cloudAvailable=remote.available!==false;
  return merged;
 }
 function schedule(reason='local-change'){
  if(backgroundCloudPaused()||!ownerVerified()||pendingCount()===0)return false;
  if(ownerTimer)root.clearTimeout(ownerTimer);
  ownerTimer=root.setTimeout(()=>{
   ownerTimer=null;
   flushOwner(reason).catch(error=>console.warn('[V57] Automatic owner sync postponed:',error?.message||error));
  },DEBOUNCE);
  return true;
 }
 async function flushOwner(reason='scheduled'){
  if(ownerFlight)return ownerFlight;
  if(backgroundCloudPaused()||!ownerVerified()||pendingCount()===0)return false;
  if(typeof root.v54SyncAllNow!=='function'){
   console.warn('[V57] Shared sync runtime is not ready; local changes remain queued.');
   return false;
  }
  ownerAttempts++;
  ownerFlight=Promise.resolve().then(()=>root.v54SyncAllNow('all')).then(result=>{
   lastOwnerResult=result===true;
   if(lastOwnerResult)lastOwnerSyncAt=Date.now();
   else console.warn('[V57] Automatic sync was not confirmed; queues and local data were retained.',{reason,pending:pendingCount()});
   return lastOwnerResult;
  }).catch(error=>{
   lastOwnerResult=false;
   console.warn('[V57] Automatic owner sync failed safely; local queue retained:',error?.message||error);
   return false;
  }).finally(()=>{ownerFlight=null;});
  return ownerFlight;
 }
 async function refreshPublicState(reason='resume',force=false){
  if(root.navigator?.onLine===false||doc.visibilityState==='hidden'||root.v45ShouldPauseBackgroundCloud?.())return false;
  if(refreshFlight)return refreshFlight;
  if(!force&&lastRefreshAt&&Date.now()-lastRefreshAt<MIN_REFRESH_GAP)return false;
  refreshAttempts++;
  const menuState=menuDeltaState();
  const jobs=[];
  const publicMenuAllowed=!menuState.pending;
  const menuLoader=typeof root.v24LoadPublicCloud==='function'
   ? root.v24LoadPublicCloud
   : typeof root.loadPublicCloudDataV21==='function'
    ? root.loadPublicCloudDataV21
    : typeof root.loadV22Public==='function' ? root.loadV22Public : null;
  let menuJobIndex=-1;
  refreshInProgress=true;
  const nativeAndroid=!!(root.Capacitor&&root.Capacitor.isNativePlatform?.()&&root.Capacitor.getPlatform?.()==='android');
  if(nativeAndroid){
   root.__ASEEL_NATIVE_CLOUD_REFRESH_ACTIVE__=true;
   root.__ASEEL_NATIVE_CLOUD_REFRESH_STARTED_AT__=Date.now();
  }
  // V24 lives in a private script scope; the stable public bridge is loadPublicCloudDataV21.
  if(publicMenuAllowed&&typeof menuLoader==='function'){
   menuJobIndex=jobs.length;
   jobs.push({name:'public-menu-and-branch-data',run:()=>menuLoader()});
  }
  if(typeof root.v54RefreshSharedContent==='function'){
   jobs.push({name:'shared-page-content',run:()=>root.v54RefreshSharedContent(false)});
  }
  if(typeof root.v47RefreshCloudSettings==='function'){
   jobs.push({name:'service-hours-and-status',run:()=>root.v47RefreshCloudSettings()});
  }
  if(!jobs.length){refreshInProgress=false;return false;}
  lastRefreshDiagnostics={reason:String(reason||'refresh'),startedAt:Date.now(),finishedAt:0,status:'running',jobs:[]};
  if(nativeAndroid)root.__ASEEL_NATIVE_CLOUD_REFRESH_DIAGNOSTICS__=lastRefreshDiagnostics;
  refreshFlight=(async()=>{
   const results=[];
   for(const job of jobs){
    const phase={name:job.name,startedAt:Date.now(),finishedAt:0,durationMs:0,status:'running'};
    lastRefreshDiagnostics.jobs.push(phase);
    try{
     const value=await job.run();
     phase.finishedAt=Date.now();phase.durationMs=phase.finishedAt-phase.startedAt;
     phase.status=value===false?'returned-false':'fulfilled';
     results.push({status:'fulfilled',value});
    }catch(error){
     phase.finishedAt=Date.now();phase.durationMs=phase.finishedAt-phase.startedAt;
     phase.status='rejected';phase.error=String(error?.message||error||'refresh-error').slice(0,180);
     results.push({status:'rejected',reason:error});
    }
   }
   lastRefreshAt=Date.now();
   const failed=results.map((value,index)=>({name:jobs[index].name,...value}))
    .filter(value=>value.status==='rejected'||value.value===false);
   if(menuJobIndex>=0&&ownerVerified()&&results[menuJobIndex]?.status==='fulfilled'&&results[menuJobIndex].value!==false){
    if(!saveMenuBaseline())console.warn('[V57] Could not refresh owner menu baseline after verified remote refresh.');
   }
   if(failed.length)console.warn('[V57] Shared cloud refresh partially postponed:',failed.map(x=>x.name+': '+String(x.reason||'not_confirmed')).join(' | '),reason);
   lastRefreshDiagnostics.finishedAt=Date.now();
   lastRefreshDiagnostics.status=failed.length?'partial':'complete';
   lastRefreshDiagnostics.durationMs=lastRefreshDiagnostics.finishedAt-lastRefreshDiagnostics.startedAt;
   return failed.length===0;
  })().catch(error=>{
   if(lastRefreshDiagnostics){lastRefreshDiagnostics.finishedAt=Date.now();lastRefreshDiagnostics.durationMs=lastRefreshDiagnostics.finishedAt-lastRefreshDiagnostics.startedAt;lastRefreshDiagnostics.status='failed';lastRefreshDiagnostics.error=String(error?.message||error||'refresh-error').slice(0,180);}
   throw error;
  }).finally(()=>{
   refreshInProgress=false;
   refreshFlight=null;
   if(nativeAndroid){
    root.__ASEEL_NATIVE_CLOUD_REFRESH_ACTIVE__=false;
    root.__ASEEL_NATIVE_CLOUD_REFRESH_FINISHED_AT__=Date.now();
   }
  });
  return refreshFlight;
 }
 function onResume(reason){
  if(doc.visibilityState==='hidden'||root.navigator?.onLine===false)return;
  root.setTimeout(()=>{refreshPublicState(reason).catch(()=>{});schedule(reason);},300);
 }
 const nativeSet=Storage.prototype.setItem;
 if(!nativeSet.__aseelSharedCloudSyncV57){
  const wrapped=function(key,value){
   const result=nativeSet.call(this,key,value);
   if(this===root.localStorage&&!refreshInProgress&&TRACKED_KEYS.has(String(key)))schedule('local-storage:'+String(key));
   return result;
  };
  wrapped.__aseelSharedCloudSyncV57=true;Storage.prototype.setItem=wrapped;
 }
 root.AseelSharedCloudSyncV57=Object.freeze({
  installed:true,version:VERSION,pollIntervalMs:POLL_INTERVAL,debounceMs:DEBOUNCE,
  schedule,flushOwner,refreshPublicState,mergeRemoteMenuItem,
  getState:()=>{
   const menu=menuDeltaState();
   return {installed:true,version:VERSION,pollIntervalMs:POLL_INTERVAL,debounceMs:DEBOUNCE,
    ownerVerified:ownerVerified(),ownerMenuPending:menu.pending,ownerMenuPendingReason:menu.reason,
    pendingCount:pendingCount(),ownerAttempts,refreshAttempts,lastOwnerSyncAt,lastRefreshAt,lastOwnerResult,
    ownerBusy:!!ownerFlight,refreshBusy:!!refreshFlight,refreshInProgress,
    nativeCloudRefreshActive:root.__ASEEL_NATIVE_CLOUD_REFRESH_ACTIVE__===true,
    refreshDiagnostics:lastRefreshDiagnostics?{...lastRefreshDiagnostics,jobs:lastRefreshDiagnostics.jobs.map(job=>({...job}))}:null,
    nativeHomeRenderDeferred:root.__ASEEL_NATIVE_HOME_RENDER_DEFERRED__||null};
  }
 });
 root.addEventListener('online',()=>onResume('network-online'));
 root.addEventListener('pageshow',()=>onResume('pageshow'));
 root.addEventListener('focus',()=>onResume('focus'));
 doc.addEventListener('visibilitychange',()=>{if(doc.visibilityState==='visible')onResume('visibility-resume');});
 for(const name of ['v45-owner-ready','v46-owner-ready','aseel:main-ui-ready']){
  root.addEventListener(name,()=>{schedule(name);onResume(name);});
  doc.addEventListener(name,()=>{schedule(name);onResume(name);});
 }
 root.addEventListener('v45-owner-logout',()=>{
  if(ownerTimer){root.clearTimeout(ownerTimer);ownerTimer=null;}
 });
 root.setInterval(()=>{
  if(doc.visibilityState!=='hidden'&&root.navigator?.onLine!==false)onResume('45-second-refresh');
 },POLL_INTERVAL);
 root.setTimeout(()=>schedule('initial-owner-queue-check'),1000);
})(window,document);