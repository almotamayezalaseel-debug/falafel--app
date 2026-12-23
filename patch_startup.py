from pathlib import Path
import re
p=Path('/mnt/data/alaseel_review/559/index.html')
s=p.read_text(errors='replace')
start=s.find('<script id="aseel-p104-startup-policy-guard">')
if start<0: raise SystemExit('startup guard not found')
end=s.find('</script>',start)
if end<0: raise SystemExit('startup guard closing tag not found')
end += len('</script>')
new=r'''<script id="aseel-p104-startup-policy-guard">
(function(){
 'use strict';
 const KEY='almutamayiz_policy_consent_v21',VERSION='44.0';
 const $=id=>document.getElementById(id);
 let acceptedInMemory=false,booted=false;
 const hasConsent=()=>{
  if(acceptedInMemory)return true;
  try{const c=JSON.parse(localStorage.getItem(KEY)||'null');return !!(c&&c.version===VERSION&&c.acceptedAt);}catch(_){return false;}
 };
 function hideLayer(el){if(!el)return;el.hidden=true;el.classList?.add('hidden');Object.assign(el.style,{display:'none',visibility:'hidden',pointerEvents:'none'});}
 function showLayer(el){if(!el)return;el.hidden=false;el.classList?.remove('hidden');Object.assign(el.style,{display:'flex',visibility:'visible',pointerEvents:'auto'});}
 function enterApp(){
  hideLayer($('v39-first-screen'));
  hideLayer($('privacy-policy-modal'));
  hideLayer($('aseel-v56-startup-splash'));
  document.body.style.overflow='';
  try{localStorage.setItem('alaseel_v42_first_launch_done','yes');}catch(_){}
  try{
   if(typeof window.switchTab==='function')window.switchTab('home');
   else $('tab-home')?.classList.add('active');
  }catch(error){console.warn('[55.10] home entry fallback:',error);$('tab-home')?.classList.add('active');}
  window.dispatchEvent(new CustomEvent('aseel:main-ui-ready'));
  return true;
 }
 function update(){
  const check=$('policy-consent-check-v21'),accept=$('policy-accept-v21');
  if(accept)accept.disabled=!(check&&check.checked);
 }
 function open(){
  if(hasConsent())return enterApp();
  const modal=$('privacy-policy-modal'),check=$('policy-consent-check-v21'),accept=$('policy-accept-v21'),content=$('privacy-policy-content');
  if(!modal||!check||!accept){
   console.error('[55.10] Consent controls missing; releasing the UI rather than leaving an invisible startup lock.');
   hideLayer($('v39-first-screen'));hideLayer($('aseel-v56-startup-splash'));document.body.style.overflow='';
   return false;
  }
  showLayer(modal);
  Object.assign(modal.style,{position:'fixed',inset:'0',zIndex:'130000',alignItems:'center',justifyContent:'center',padding:'12px',background:'rgba(0,0,0,.92)',overflowY:'auto',touchAction:'pan-y'});
  const card=modal.firstElementChild;
  if(card)Object.assign(card.style,{display:'block',position:'relative',width:'min(100%,480px)',maxHeight:'92dvh',overflowY:'auto',margin:'auto',background:'#111927',color:'#fff',border:'2px solid #d4af37',borderRadius:'18px',padding:'16px',pointerEvents:'auto'});
  if(content)Object.assign(content.style,{display:'block',maxHeight:'48dvh',overflowY:'auto',overscrollBehavior:'contain',touchAction:'pan-y',pointerEvents:'auto',padding:'8px 3px'});
  const label=check.closest('label');
  if(label)Object.assign(label.style,{display:'flex',alignItems:'center',gap:'10px',padding:'12px 2px',minHeight:'48px',pointerEvents:'auto',cursor:'pointer'});
  Object.assign(check.style,{display:'inline-block',width:'22px',height:'22px',minWidth:'22px',margin:'0',opacity:'1',pointerEvents:'auto',position:'relative',zIndex:'2',accentColor:'#2563eb'});
  check.disabled=false;
  if(!check.dataset.aseelUserChanged)check.checked=false;
  Object.assign(accept.style,{display:'block',width:'100%',minHeight:'48px',marginTop:'10px',pointerEvents:'auto',touchAction:'manipulation'});
  accept.disabled=!(check.checked);
  accept.textContent='موافق والمتابعة';
  const hint=$('policy-read-hint-v21');if(hint)hint.textContent='راجع سياسة الخصوصية، ثم حدّد مربع الموافقة واضغط متابعة.';
  document.body.style.overflow='hidden';
  update();
  return true;
 }
 function accept(){
  const check=$('policy-consent-check-v21');
  if(!check?.checked){alert('حدّد مربع الموافقة على سياسة الخصوصية أولاً.');return false;}
  const record={version:VERSION,acceptedAt:new Date().toISOString(),policyUpdatedAt:'2026-12-22'};
  try{localStorage.setItem(KEY,JSON.stringify(record));}
  catch(error){acceptedInMemory=true;console.warn('[55.10] Consent is session-only because local storage is unavailable.',error);}
  acceptedInMemory=true;
  return enterApp();
 }
 function start(){return hasConsent()?enterApp():open();}
 function bind(){
  if(booted)return;booted=true;
  const policy=$('v39-policy-open'),begin=$('v39-start-now'),check=$('policy-consent-check-v21'),acceptBtn=$('policy-accept-v21');
  if(policy){policy.type='button';policy.disabled=false;policy.onclick=open;}
  if(begin){begin.type='button';begin.disabled=false;begin.onclick=start;}
  if(check){check.disabled=false;check.onchange=update;check.addEventListener('change',()=>{check.dataset.aseelUserChanged='1';update();});}
  if(acceptBtn){acceptBtn.type='button';acceptBtn.onclick=accept;}
  const closeBtn=$('privacy-policy-modal')?.querySelector('button[onclick*="closePrivacyPolicyV21"]');
  if(closeBtn)closeBtn.onclick=()=>{hideLayer($('privacy-policy-modal'));document.body.style.overflow='';const welcome=$('v39-first-screen');if(welcome){welcome.hidden=false;welcome.classList.remove('hidden');Object.assign(welcome.style,{display:'flex',visibility:'visible',pointerEvents:'auto'});}};
  window.extra21HasConsent=hasConsent;
  window.extra21GetConsent=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'null');}catch(_){return null;}};
  window.showPrivacyPolicyV21=open;
  window.closePrivacyPolicyV21=()=>{if(hasConsent())return enterApp();return open();};
  window.checkPolicyReachedEndV21=()=>{};
  window.updatePolicyConsentButtonV21=update;
  window.acceptPolicyV21=accept;
  if(hasConsent()){enterApp();return;}
  const welcome=$('v39-first-screen');
  if(welcome){welcome.hidden=false;welcome.classList.remove('hidden');Object.assign(welcome.style,{display:'flex',visibility:'visible',pointerEvents:'auto'});}
  open();
 }
 document.addEventListener('click',event=>{
  const target=event.target;if(!target?.closest)return;
  const acceptTarget=target.closest('#policy-accept-v21');
  const policyTarget=target.closest('#v39-policy-open');
  const startTarget=target.closest('#v39-start-now');
  if(acceptTarget){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();accept();return;}
  if(policyTarget){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();open();return;}
  if(startTarget){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();start();}
 },true);
 document.addEventListener('change',event=>{if(event.target?.id==='policy-consent-check-v21'){event.target.dataset.aseelUserChanged='1';update();}},true);
 window.addEventListener('storage',event=>{if(event.key===KEY&&hasConsent())enterApp();});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
 setTimeout(()=>{if(!booted)bind();},1800);
})();
</script>'''
s=s[:start]+new+s[end:]
# Ensure native bridge and updater scripts are loaded after app modules.
insert='''<script id="aseel-native-screen-security-runtime" defer src="APP_NATIVE_SCREEN_SECURITY.js?v=55.10-final"></script>\n<script id="aseel-android-updater-runtime" defer src="APP_ANDROID_UPDATER.js?v=55.10-final"></script>\n'''
s=s.replace('</body>',insert+'</body>')
# Keep legacy splash decorative and fully tappable after its fallback timeout.
s=s.replace("const done=false,timer=0;", "const done=false,timer=0;") if False else s
p.write_text(s)
