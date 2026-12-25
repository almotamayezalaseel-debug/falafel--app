/* V57 shared cloud synchronization. Local queues flush only for a verified online owner. */
(function installAseelSharedCloudSyncV57(root,doc){
 'use strict';
 if(!root||!doc||root.AseelSharedCloudSyncV57?.installed)return;
 const VERSION='55.16.0',POLL_INTERVAL=45000,DEBOUNCE=900;
 const QUEUE_KEYS=new Set(['alaseel_offline_sync_queue_v45','alaseel_v46_content_pending','alaseel_v54_shared_settings_pending','alaseel_v54_shared_datasets_pending','alaseel_v47_hours_pending','alaseel_v45_profile_name_pending']);
 let ownerTimer=null,ownerFlight=null,refreshFlight=null,lastRefreshAt=0,lastOwnerSyncAt=0,lastOwnerResult=null,ownerAttempts=0,refreshAttempts=0;
 function read(key,fallback=null){try{const raw=root.localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);}catch(_){return fallback;}}
 function count(value){if(value===true)return 1;if(Array.isArray(value))return value.length;if(value&&typeof value==='object')return Object.keys(value).length;return 0;}
 function pendingCount(){let n=0;for(const key of QUEUE_KEYS)n+=count(read(key,null));return n;}
 function ownerVerified(){try{return root.navigator?.onLine!==false&&root.v45IsCloudOwner?.()===true&&root.v21OwnerIsVerified?.()===true&&!!root.v21OwnerToken?.()&&root.v45OfflineOwnerMode!==true&&root.sessionStorage?.getItem('v45_offline_owner_active')!=='1';}catch(_){return false;}}
 function schedule(reason='local-change'){
  if(!ownerVerified()||pendingCount()===0)return false;
  if(ownerTimer)root.clearTimeout(ownerTimer);
  ownerTimer=root.setTimeout(()=>{ownerTimer=null;flushOwner(reason).catch(error=>console.warn('[V57] Automatic owner sync postponed:',error?.message||error));},DEBOUNCE);
  return true;
 }
 async function flushOwner(reason='scheduled'){
  if(ownerFlight)return ownerFlight;
  if(!ownerVerified()||pendingCount()===0)return false;
  if(typeof root.v54SyncAllNow!=='function'){console.warn('[V57] Shared sync runtime is not ready; local queue retained.');return false;}
  ownerAttempts++;
  ownerFlight=Promise.resolve().then(()=>root.v54SyncAllNow('all')).then(result=>{lastOwnerResult=result===true;if(result===true)lastOwnerSyncAt=Date.now();else console.warn('[V57] Automatic sync not confirmed; local queue retained.',{reason,pending:pendingCount()});return result===true;})
   .catch(error=>{lastOwnerResult=false;console.warn('[V57] Automatic owner sync failed safely; local queue retained:',error?.message||error);return false;})
   .finally(()=>{ownerFlight=null;});
  return ownerFlight;
 }
 async function refreshPublicState(reason='resume'){
  if(root.navigator?.onLine===false||doc.visibilityState==='hidden'||root.v45ShouldPauseBackgroundCloud?.())return false;
  if(refreshFlight)return refreshFlight;refreshAttempts++;
  const jobs=[];
  if(typeof root.v54RefreshSharedContent==='function')jobs.push(Promise.resolve().then(()=>root.v54RefreshSharedContent(false)));
  if(typeof root.v47RefreshCloudSettings==='function')jobs.push(Promise.resolve().then(()=>root.v47RefreshCloudSettings()));
  if(!jobs.length)return false;
  refreshFlight=Promise.allSettled(jobs).then(results=>{lastRefreshAt=Date.now();const failures=results.filter(x=>x.status==='rejected');if(failures.length)console.warn('[V57] Shared customer refresh partially postponed:',failures.map(x=>String(x.reason)).join(' | '),reason);return failures.length===0;}).finally(()=>{refreshFlight=null;});
  return refreshFlight;
 }
 function onResume(reason){if(doc.visibilityState==='hidden'||root.navigator?.onLine===false)return;root.setTimeout(()=>{refreshPublicState(reason).catch(()=>{});schedule(reason);},300);}
 const nativeSet=Storage.prototype.setItem;
 if(!nativeSet.__aseelSharedCloudSyncV57){const wrapped=function(key,value){const result=nativeSet.call(this,key,value);if(this===root.localStorage&&QUEUE_KEYS.has(String(key)))schedule('queue:'+String(key));return result;};wrapped.__aseelSharedCloudSyncV57=true;Storage.prototype.setItem=wrapped;}
 root.AseelSharedCloudSyncV57=Object.freeze({installed:true,version:VERSION,pollIntervalMs:POLL_INTERVAL,debounceMs:DEBOUNCE,schedule,flushOwner,refreshPublicState,getState:()=>({installed:true,version:VERSION,pollIntervalMs:POLL_INTERVAL,debounceMs:DEBOUNCE,ownerVerified:ownerVerified(),pendingCount:pendingCount(),ownerAttempts,refreshAttempts,lastOwnerSyncAt,lastRefreshAt,lastOwnerResult,ownerBusy:!!ownerFlight})});
 root.addEventListener('online',()=>onResume('network-online'));root.addEventListener('pageshow',()=>onResume('pageshow'));root.addEventListener('focus',()=>onResume('focus'));
 doc.addEventListener('visibilitychange',()=>{if(doc.visibilityState==='visible')onResume('visibility-resume');});
 for(const name of ['v45-owner-ready','v46-owner-ready','aseel:main-ui-ready'])root.addEventListener(name,()=>{schedule(name);onResume(name);});
 root.addEventListener('v45-owner-logout',()=>{if(ownerTimer){root.clearTimeout(ownerTimer);ownerTimer=null;}});
 root.setInterval(()=>{if(doc.visibilityState!=='hidden'&&root.navigator?.onLine!==false)onResume('45-second-refresh');},POLL_INTERVAL);
 root.setTimeout(()=>onResume('initial-ready'),1000);
})(window,document);