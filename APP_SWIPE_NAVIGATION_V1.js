(function installAseelSwipeNavigation(root, doc) {
  "use strict";
  if (!root || !doc || (root.__ASEEL_SWIPE_NAVIGATION__ && root.__ASEEL_SWIPE_NAVIGATION__.installed)) return;
  var ORDER = ["home", "menu", "cart", "orders", "auth"];
  var START_DISTANCE = 14, COMMIT_DISTANCE = 68;
  var start = null, horizontal = false, suppressClickUntil = 0;
  var state = { installed:true, version:"55.17-swipe", navigationCount:0,
    lastDirection:"", lastFrom:"", lastTo:"", lastIgnoredReason:"" };
  function activeTab() {
    var el = doc.querySelector(".tab-section.active[id^='tab-']");
    return el && el.id ? el.id.slice(4) : "";
  }
  function closest(el, selector) { return el && el.closest ? el.closest(selector) : null; }
  function drawerOpen() {
    return !!((doc.getElementById("sidebar") && doc.getElementById("sidebar").classList.contains("open")) ||
      (doc.getElementById("sidebar-backdrop") && doc.getElementById("sidebar-backdrop").classList.contains("open")));
  }
  function overlayOpen() {
    if (drawerOpen()) return true;
    var ids = ["privacy-policy-modal","v22-item-modal","exit-app-modal","logout-confirm-modal",
      "owner-logout-modal","notifications-modal","notif-modal","v52-redemption-modal",
      "v43-branch-picker","v37-owner-modal","v41-reset-modal","v45-owner-overlay"];
    for (var i=0;i<ids.length;i++) {
      var el=doc.getElementById(ids[i]);
      if(!el||el.hidden||el.classList.contains("hidden"))continue;
      var css=root.getComputedStyle(el);
      if(css.display!=="none"&&css.visibility!=="hidden"&&css.opacity!=="0")return true;
    }
    return false;
  }
  function canStart(target) {
    if(!target||overlayOpen())return false;
    var inHeader=!!closest(target,"#main-header"),inBottom=!!closest(target,".bottom-nav");
    var inActive=!!closest(target,".tab-section.active");
    if(!inHeader&&!inBottom&&!inActive)return false;
    if(activeTab()==="chat")return false;
    if(closest(target,"input,textarea,select,[contenteditable='true'],[role='dialog'],.modal,[aria-modal='true']"))return false;
    if(!inHeader&&!inBottom){
      if(closest(target,"button,a,[role='button'],.overflow-x-auto,.overflow-x-scroll,.custom-scroll,[data-no-swipe],.no-swipe"))return false;
      var parent=target.parentElement;
      while(parent&&parent!==doc.body){
        var css=root.getComputedStyle(parent);
        if((css.overflowX==="auto"||css.overflowX==="scroll")&&parent.scrollWidth>parent.clientWidth+6)return false;
        parent=parent.parentElement;
      }
    }
    return true;
  }
  function navigate(direction) {
    var current=activeTab(),index=ORDER.indexOf(current);
    if(index<0){state.lastIgnoredReason="tab-not-in-primary-navigation";return false;}
    var next=index+(direction==="left"?1:-1);
    if(next<0||next>=ORDER.length){state.lastIgnoredReason="navigation-boundary";return false;}
    if(typeof root.switchTab!=="function"){state.lastIgnoredReason="switchTab-not-ready";return false;}
    var target=ORDER[next],result=root.switchTab(target);
    if(result===false){state.lastIgnoredReason="switchTab-rejected";return false;}
    state.navigationCount++;state.lastDirection=direction;state.lastFrom=current;state.lastTo=target;state.lastIgnoredReason="";
    return true;
  }
  function onStart(event) {
    if(!event.touches||event.touches.length!==1){start=null;return;}
    var point=event.touches[0];
    if(!canStart(event.target)){start=null;horizontal=false;return;}
    start={x:point.clientX,y:point.clientY,target:event.target,time:Date.now()};
    horizontal=false;
  }
  function onMove(event) {
    if(!start||!event.touches||event.touches.length!==1)return;
    var point=event.touches[0],dx=point.clientX-start.x,dy=point.clientY-start.y;
    if(!horizontal&&Math.abs(dx)>=START_DISTANCE&&Math.abs(dx)>Math.abs(dy)*1.35)horizontal=true;
    if(horizontal&&event.cancelable)event.preventDefault();
  }
  function onEnd(event) {
    if(!start)return;
    if(event.changedTouches&&event.changedTouches.length){
      var point=event.changedTouches[0],dx=point.clientX-start.x,dy=point.clientY-start.y;
      var direction=dx<0?"left":"right";
      var committed=horizontal&&Math.abs(dx)>=COMMIT_DISTANCE&&Math.abs(dx)>Math.abs(dy)*1.35;
      start=null;horizontal=false;
      if(committed&&navigate(direction)){suppressClickUntil=Date.now()+550;if(event.cancelable)event.preventDefault();}
      return;
    }
    start=null;horizontal=false;
  }
  function onCancel(){start=null;horizontal=false;}
  function suppressClick(event) {
    if(Date.now()<suppressClickUntil){event.preventDefault();event.stopPropagation();if(event.stopImmediatePropagation)event.stopImmediatePropagation();}
  }
  doc.addEventListener("touchstart",onStart,{capture:true,passive:true});
  doc.addEventListener("touchmove",onMove,{capture:true,passive:false});
  doc.addEventListener("touchend",onEnd,{capture:true,passive:false});
  doc.addEventListener("touchcancel",onCancel,{capture:true,passive:true});
  doc.addEventListener("click",suppressClick,true);
  root.__ASEEL_SWIPE_NAVIGATION__=state;
  root.AseelSwipeNavigation=Object.freeze({version:state.version,navigate:navigate,getState:function(){
    return {installed:state.installed,version:state.version,navigationCount:state.navigationCount,
      lastDirection:state.lastDirection,lastFrom:state.lastFrom,lastTo:state.lastTo,lastIgnoredReason:state.lastIgnoredReason};
  }});
})(typeof window!=="undefined"?window:null,typeof document!=="undefined"?document:null);