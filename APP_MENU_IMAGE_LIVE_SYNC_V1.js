/* Release 55.0.0 — targeted Realtime content changes, no whole-table polling; behavior retained. */
(function(root,doc){
 'use strict';
 if(!root||!doc||root.__ASEEL_MENU_IMAGE_LIVE_SYNC__)return;
 const state=root.__ASEEL_MENU_IMAGE_LIVE_SYNC__={version:'1.2.0-delta',table:'public.menu_items',status:'waiting-client',eventCount:0,lastEventAt:0,lastRefreshAt:0,lastError:'',lastReason:'',pendingMenuIds:[]};
 const client=root.supabaseClientV45||null;
 if(!client||typeof client.channel!=='function'){state.status='client-unavailable';return;}
 const pendingIds=new Set();let timer=null,inFlight=null;
 const canRead=()=>!!root.navigator?.onLine&&!root.v45ShouldPauseBackgroundCloud?.();
 async function flushMenuIds(reason){
  if(!canRead()){state.status='waiting-online';return false;} if(inFlight)return inFlight;
  const ids=[...pendingIds];if(!ids.length)return true;
  inFlight=(async()=>{for(const id of ids){const ok=await root.v24RefreshMenuRows?.(reason||'menu-delta',id);if(ok===false)throw new Error('تعذر تحديث الصنف المحدد من السحابة.');pendingIds.delete(id);}state.pendingMenuIds=[...pendingIds];state.lastError='';state.lastRefreshAt=Date.now();state.lastReason=reason||'menu-delta';state.status='synced';return true;})().catch(e=>{state.lastError=String(e?.message||e);state.status='refresh-failed';return false;}).finally(()=>{inFlight=null;});return inFlight;
 }
 function scheduleMenu(payload){state.eventCount++;state.lastEventAt=Date.now();const type=String(payload?.eventType||'').toUpperCase(),row=type==='DELETE'?payload?.old:payload?.new;if(row?.id!=null)pendingIds.add(String(row.id));state.pendingMenuIds=[...pendingIds];if(!canRead()){state.status='waiting-online';return;}if(timer)root.clearTimeout(timer);timer=root.setTimeout(()=>{timer=null;flushMenuIds('menu-'+(type||'change').toLowerCase());},240);}
 async function refreshAddons(){if(!canRead())return false;try{await root.v54ReloadFreeAddons?.();await root.v41ReloadPaidAddons?.(true);state.lastRefreshAt=Date.now();state.status='addons-synced';return true;}catch(e){state.lastError=String(e?.message||e);state.status='addons-refresh-failed';return false;}}
 async function refreshFlavors(){if(!canRead())return false;try{const ok=await root.v24RefreshPublicSection?.('flavors');if(ok===false)throw new Error('flavors-refresh-not-confirmed');state.lastRefreshAt=Date.now();state.status='flavors-synced';return true;}catch(e){state.lastError=String(e?.message||e);state.status='flavors-refresh-failed';return false;}}
 try{
  const channel=client.channel('aseel-menu-content-delta-r84');
  const refreshSection=(section)=>{state.eventCount++;state.lastEventAt=Date.now();if(!canRead())return;Promise.resolve(root.v24RefreshPublicSection?.(section)).then(ok=>{if(ok===false)throw new Error(section+'-refresh-not-confirmed');state.lastRefreshAt=Date.now();state.status=section+'-synced';}).catch(e=>{state.lastError=String(e?.message||e);state.status=section+'-refresh-failed';});};
  channel.on('postgres_changes',{event:'*',schema:'public',table:'menu_items'},scheduleMenu)
   .on('postgres_changes',{event:'*',schema:'public',table:'flavors'},refreshFlavors)
   .on('postgres_changes',{event:'*',schema:'public',table:'menu_addons'},refreshAddons)
   .on('postgres_changes',{event:'*',schema:'public',table:'menu_addons_paid'},refreshAddons)
   .on('postgres_changes',{event:'*',schema:'public',table:'branches'},()=>refreshSection('branches'))
   .on('postgres_changes',{event:'*',schema:'public',table:'branch_menu'},()=>refreshSection('branch_menu'))
   .on('postgres_changes',{event:'*',schema:'public',table:'wallets'},()=>refreshSection('wallets'))
   .on('postgres_changes',{event:'*',schema:'public',table:'app_settings'},()=>refreshSection('app_settings'))
   .on('postgres_changes',{event:'*',schema:'public',table:'app_updates'},()=>refreshSection('app_updates'))
   .on('postgres_changes',{event:'*',schema:'public',table:'robot_training'},()=>refreshSection('robot_training'))
   .subscribe(status=>{state.status=String(status||'unknown').toLowerCase();if(state.status==='channel_error'||state.status==='timed_out')state.lastError=state.status;else if(state.status==='subscribed'){state.lastError='';if(pendingIds.size)flushMenuIds('menu-resubscribe');}});
  state.channel=channel;
 }catch(e){state.status='subscribe-error';state.lastError=String(e?.message||e);}
 root.addEventListener('online',()=>{if(pendingIds.size)flushMenuIds('menu-online-pending-only');});
 doc.addEventListener('visibilitychange',()=>{if(doc.visibilityState==='visible'&&pendingIds.size)flushMenuIds('menu-visible-pending-only');});
 state.handleChange=scheduleMenu;state.flushMenuIds=flushMenuIds;state.refreshAddons=refreshAddons;state.refreshFlavors=refreshFlavors;state.reconcile=reason=>flushMenuIds(reason||'manual-pending-menu-delta');
 state.dispose=()=>{if(timer)root.clearTimeout(timer);try{client.removeChannel?.(state.channel);}catch(_){}state.status='disposed';};state.status='listening';
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:null);
