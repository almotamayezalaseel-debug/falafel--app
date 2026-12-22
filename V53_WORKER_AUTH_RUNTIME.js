/* V53 worker session bridge and hidden activation portal.
   Existing workers sign in through the same public phone/email + password form.
   New worker activation is available only from the private ten-tap logo portal. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),sb=window.supabaseClientV45;
 function normalizePhone(value){let d=String(value??'').replace(/[\u0660-\u0669]/g,x=>String(x.charCodeAt(0)-0x0660)).replace(/[\u06f0-\u06f9]/g,x=>String(x.charCodeAt(0)-0x06f0)).replace(/\D/g,'');if(d.startsWith('00967'))d=d.slice(5);else if(d.startsWith('967'))d=d.slice(3);if(d.startsWith('0')&&d.length===10)d=d.slice(1);return /^(70|71|73|77|78)\d{7}$/.test(d)?d:'';}

 // Private gate login: the Edge Function validates the worker phone/password;
 // the returned worker code is compared before adopting the session.
 function normalizeWorkerCode(value){
  let code=String(value??'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x0660)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06f0)).trim().toUpperCase().replace(/\s+/g,'');
  code=code.replace(/^ع-/,'W-').replace(/^ع(?=\d)/,'W-');
  if(/^\d{6,20}$/.test(code))code='W-'+code.slice(0);
  return /^W-\d{6,20}$/.test(code)?code:'';
 }
 window.v54WorkerGateLogin=async function({phone,workerCode,password,statusNode}={}){
  const status=statusNode||null,feedback=window.AseelOperationFeedback;
  const say=(message,bad=false)=>{if(status){status.textContent=message;status.style.color=bad?'#fca5a5':'#fde68a';}};
  const normalizedPhone=normalizePhone(phone),normalizedCode=normalizeWorkerCode(workerCode),secret=String(password??'');
  if(!navigator.onLine){say('يلزم الاتصال بالإنترنت للتحقق من العامل.',true);return false;}
  if(!sb?.functions?.invoke||!sb?.auth?.setSession){say('خدمة الدخول السحابي للعامل غير متاحة في هذه الصفحة.',true);return false;}
  if(!normalizedPhone||!normalizedCode||secret.length<8||secret.length>128){say('تحقق من رقم الهاتف ورقم العامل وكلمة المرور.',true);return false;}
  feedback?.begin('جارٍ التحقق من رقم العامل والهاتف وكلمة المرور…');
  let adoptedSession=false;
  try{
   const response=await sb.functions.invoke('v54-customer-phone-auth',{body:{action:'worker_login',phone:normalizedPhone,workerCode:normalizedCode,password:secret}});
   const data=response?.data;if(response?.error||!data?.success||!data?.session||!data?.worker)throw new Error(data?.message||response?.error?.message||'تعذر التحقق من بيانات العامل.');
   const serverCode=normalizeWorkerCode(data.worker.worker_code);
   if(!serverCode||serverCode!==normalizedCode)throw new Error('رقم العامل لا يطابق سجل الهاتف. لم يتم فتح الجلسة.');
   if(data.worker.active!==true||!data.worker.branch_id)throw new Error('حساب العامل غير نشط أو غير مرتبط بفرع.');
   const adopted=await sb.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
   if(adopted?.error||!adopted?.data?.user||!adopted?.data?.session)throw new Error('لم يتمكن التطبيق من اعتماد جلسة العامل.');
   adoptedSession=true;
   const stored=await window.v53StoreWorkerSession(adopted.data.user,data.worker,adopted.data.session);
   if(!stored){adoptedSession=false;say('تم إلغاء الدخول قبل تغيير كلمة المرور.');return false;}
   say('تم التحقق والدخول إلى طلبات الفرع.');feedback?.success('تم دخول العامل والتحقق من الفرع.');return true;
  }catch(error){
   if(adoptedSession){try{await sb.auth.signOut();}catch(_){}}
   const message=String(error?.message||'تعذر دخول العامل.');say(message,true);feedback?.error('تعذر دخول العامل: '+message);console.warn('V54 worker hidden-gate login:',message);return false;
  }
 };

 function workerPasswordChangeDialog(workerName){
  return new Promise(resolve=>{
   let overlay=document.getElementById('v53-worker-password-change');
   if(overlay)overlay.remove();
   overlay=document.createElement('div');overlay.id='v53-worker-password-change';
   overlay.style.cssText='position:fixed;inset:0;z-index:70020;background:#000e;display:flex;align-items:center;justify-content:center;padding:14px;direction:rtl';
   overlay.innerHTML=`<section style="width:min(100%,430px);background:#101827;color:#fff;border:1.5px solid #d4af37;border-radius:18px;padding:17px;box-shadow:0 18px 55px #000b"><h3 style="color:#f5d76e;font-size:18px;font-weight:1000">تأمين حساب العامل</h3><p style="font-size:12px;line-height:1.9;color:#cbd5e1;margin:8px 0">هذه أول مرة تدخل فيها إلى حساب العامل ${String(workerName||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}. اختر كلمة مرور جديدة لا تقل عن 10 خانات وتحتوي على حروف وأرقام.</p><input id="v53-worker-new-password" type="password" autocomplete="new-password" minlength="10" maxlength="128" class="v45-field" placeholder="كلمة المرور الجديدة"><input id="v53-worker-new-password-confirm" type="password" autocomplete="new-password" minlength="10" maxlength="128" class="v45-field" placeholder="تأكيد كلمة المرور"><p id="v53-worker-password-status" role="status" aria-live="polite" style="min-height:36px;color:#fde68a;font-size:11px;line-height:1.8"></p><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button id="v53-worker-password-save" type="button" style="background:#d4af37;color:#111827;border-radius:10px;min-height:44px;font-weight:1000">حفظ والمتابعة</button><button id="v53-worker-password-cancel" type="button" style="border:1px solid #64748b;border-radius:10px;color:#fff;min-height:44px">إلغاء الدخول</button></div></section>`;
   document.body.appendChild(overlay);
   const next=overlay.querySelector('#v53-worker-new-password'),confirm=overlay.querySelector('#v53-worker-new-password-confirm'),status=overlay.querySelector('#v53-worker-password-status'),save=overlay.querySelector('#v53-worker-password-save');
   let finished=false;
   const done=value=>{if(finished)return;finished=true;overlay.remove();resolve(value);};
   overlay.querySelector('#v53-worker-password-cancel').onclick=()=>done(null);
   save.onclick=()=>{const a=String(next.value||''),b=String(confirm.value||'');if(a.length<10||!/\p{L}/u.test(a)||!/[0-9]/.test(a)){status.textContent='استخدم 10 خانات على الأقل، وحرفاً واحداً ورقماً واحداً على الأقل.';return;}if(a!==b){status.textContent='كلمتا المرور غير متطابقتين.';confirm.focus();return;}done(a);};
   next.focus();
  });
 }
 window.v53StoreWorkerSession=async function(authUser,worker,session){
  if(!authUser?.id||!worker?.id||worker.active!==true||!worker.branch_id||!session?.access_token||!session?.refresh_token)throw new Error('لا يمكن اعتماد حساب عامل غير نشط أو غير مرتبط بفرع.');
  let mustChange=worker.must_change_password===true;
  if(mustChange){
   const newPassword=await workerPasswordChangeDialog(worker.name||'العامل');
   if(!newPassword){try{await sb?.auth?.signOut?.();}catch(_){}localStorage.removeItem('almutamayiz_user_v9');sessionStorage.removeItem('almutamayiz_auth_session_v32');return false;}
   const changed=await sb.auth.updateUser({password:newPassword});
   if(changed?.error)throw changed.error;
   const completed=await sb.rpc('owner_complete_password_setup',{p_worker_id:worker.id});
   if(completed?.error||completed?.data?.success!==true)throw (completed?.error||new Error('تعذر تأكيد تغيير كلمة المرور في سجل العامل.'));
   mustChange=false;worker.must_change_password=false;
  }
  const user={id:authUser.id,auth_user_id:authUser.id,name:String(worker.name||'عامل'),email:String(authUser.email||''),phone:String(worker.phone||''),role:'worker',worker_id:worker.id,branch_id:worker.branch_id,worker_code:String(worker.worker_code||''),language:worker.language||'ar',active:true,must_change_password:mustChange,profilePic:''};
  try{localStorage.setItem('almutamayiz_user_v9',JSON.stringify(user));sessionStorage.setItem('almutamayiz_auth_session_v32',JSON.stringify(session));sessionStorage.removeItem('v45_offline_owner_intent');}
  catch(_){throw new Error('تعذر حفظ جلسة العامل على هذا الجهاز. تحقق من مساحة المتصفح.');}
  window.currentUser=user;try{currentUser=user;}catch(_){}
  if($('auth-pass'))$('auth-pass').value='';if($('auth-pass-confirm'))$('auth-pass-confirm').value='';
  window.applyUserSession?.();window.switchTab?.('menu');
  return true;
 };
 window.v53OpenWorkerActivation=function(){
  if(!sb?.auth||!navigator.onLine){alert('تفعيل حساب العامل يحتاج اتصالاً بالإنترنت.');return false;}
  let modal=$('v53-worker-activation');
  if(!modal){modal=document.createElement('div');modal.id='v53-worker-activation';modal.style.cssText='position:fixed;inset:0;z-index:65010;background:#000e;display:none;align-items:center;justify-content:center;padding:12px;direction:rtl';
   modal.innerHTML=`<section style="width:min(100%,440px);max-height:94vh;overflow:auto;background:#101827;color:#fff;border:1.5px solid #d4af37;border-radius:18px;padding:16px"><h3 style="color:#f5d76e;font-weight:900;text-align:center;font-size:18px">تفعيل حساب العامل</h3><p style="font-size:11px;line-height:1.8;color:#cbd5e1;margin:8px 0">هذه الشاشة خاصة بالعامل الذي أنشأ له المالك سجلاً وأعطاه رقم العامل ورمز التفعيل. كلمة المرور هنا مؤقتة لإكمال الربط؛ بعد التفعيل سيطلب منك التطبيق اختيار كلمة مرورك النهائية قبل فتح طلبات الفرع. لن يظهر هذا الخيار للعملاء.</p><input id="v53-act-phone" class="v45-field" inputmode="tel" placeholder="رقم الهاتف المسجل لدى الإدارة"><input id="v53-act-email" class="v45-field" type="email" autocomplete="email" placeholder="البريد الإلكتروني للعامل"><input id="v53-act-code" class="v45-field" placeholder="رقم العامل W-000000" autocomplete="off"><input id="v53-act-invite" class="v45-field" placeholder="رمز التفعيل السري من الإدارة" autocomplete="off"><input id="v53-act-password" class="v45-field" type="password" autocomplete="new-password" placeholder="كلمة المرور المؤقتة للتفعيل (8 خانات على الأقل)"><input id="v53-act-confirm" class="v45-field" type="password" autocomplete="new-password" placeholder="تأكيد كلمة المرور"><p id="v53-act-status" class="v45-note" aria-live="polite"></p><button id="v53-act-submit" type="button" class="v45-btn v45-primary">تفعيل حسابي</button><button id="v53-act-close" type="button" class="v45-btn">إغلاق</button></section>`;
   document.body.appendChild(modal);modal.addEventListener('click',e=>{if(e.target===modal)modal.style.display='none';});$('v53-act-close').onclick=()=>{modal.style.display='none';};
   $('v53-act-submit').onclick=activate;
  }
  modal.style.display='flex';return true;
 };
 async function activate(){
  const phone=normalizePhone($('v53-act-phone')?.value),email=String($('v53-act-email')?.value||'').trim().toLowerCase(),code=String($('v53-act-code')?.value||'').trim().toUpperCase(),invite=String($('v53-act-invite')?.value||'').trim(),password=String($('v53-act-password')?.value||''),confirmPassword=String($('v53-act-confirm')?.value||'');
  const status=$('v53-act-status'),button=$('v53-act-submit');const say=(m,bad=false)=>{if(status){status.textContent=m;status.style.color=bad?'#fca5a5':'#fde68a';}};
  if(!phone||!email||!/^W-[0-9]{6,20}$/.test(code)||invite.length<16||password.length<8||password.length>128){say('تحقق من الهاتف والبريد ورقم العامل ورمز التفعيل وكلمة المرور.',true);return;}
  if(password!==confirmPassword){say('تأكيد كلمة المرور غير مطابق.',true);return;}
  if(typeof window.extra21HasConsent==='function'&&!window.extra21HasConsent()){window.showPrivacyPolicyV21?.();say('الموافقة على سياسة الخصوصية مطلوبة.',true);return;}
  button.disabled=true;button.textContent='جارٍ التفعيل…';say('جارٍ إنشاء حساب الدخول والتحقق من رمز الإدارة…');
  try{
   const created=await sb.auth.signUp({email,password,options:{data:{name:'عامل',phone}}});
   if(created.error)throw created.error;
   if(!created.data?.user||!created.data?.session)throw new Error('لم تصدر جلسة دخول بعد إنشاء الحساب. تحقق من إعداد تأكيد البريد ثم أعد المحاولة أو اطلب من المالك مراجعة الحساب.');
   const result=await sb.functions.invoke('v54-customer-phone-auth',{body:{action:'worker_claim',phone,workerCode:code,enrollmentCode:invite},headers:{Authorization:`Bearer ${created.data.session.access_token}`}});
   if(result.error||!result.data?.success||!result.data?.worker)throw new Error(result.data?.message||result.error?.message||'لم يؤكد الخادم ربط حساب العامل.');
   const stored=await window.v53StoreWorkerSession(created.data.user,result.data.worker,created.data.session);if(!stored)throw new Error('أُلغي الدخول قبل اعتماد الحساب.');
   $('v53-worker-activation').style.display='none';say('تم تفعيل الحساب وربطه بالفرع بنجاح.');alert('تم تفعيل حساب العامل. في المرات القادمة استخدم شاشة الدخول العامة برقم الهاتف أو البريد وكلمة المرور.');
  }catch(error){say(error?.message||'تعذر تفعيل حساب العامل. لم يتم تأكيد النجاح.',true);}
  finally{button.disabled=false;button.textContent='تفعيل حسابي';}
 }
})();
