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
   window.v53StoreWorkerSession(adopted.data.user,data.worker,adopted.data.session);
   say('تم التحقق والدخول إلى طلبات الفرع.');feedback?.success('تم دخول العامل والتحقق من الفرع.');return true;
  }catch(error){
   if(adoptedSession){try{await sb.auth.signOut();}catch(_){}}
   const message=String(error?.message||'تعذر دخول العامل.');say(message,true);feedback?.error('تعذر دخول العامل: '+message);console.warn('V54 worker hidden-gate login:',message);return false;
  }
 };

 window.v53StoreWorkerSession=function(authUser,worker,session){
  if(!authUser?.id||!worker?.id||worker.active!==true||!worker.branch_id||!session?.access_token||!session?.refresh_token)throw new Error('لا يمكن اعتماد حساب عامل غير نشط أو غير مرتبط بفرع.');
  const user={id:authUser.id,auth_user_id:authUser.id,name:String(worker.name||'عامل'),email:String(authUser.email||''),phone:String(worker.phone||''),role:'worker',worker_id:worker.id,branch_id:worker.branch_id,worker_code:String(worker.worker_code||''),language:worker.language||'ar',active:true,must_change_password:worker.must_change_password===true,profilePic:''};
  try{localStorage.setItem('almutamayiz_user_v9',JSON.stringify(user));sessionStorage.setItem('almutamayiz_auth_session_v32',JSON.stringify(session));sessionStorage.removeItem('v45_offline_owner_intent');}
  catch(_){throw new Error('تعذر حفظ جلسة العامل على هذا الجهاز. تحقق من مساحة المتصفح.');}
  window.currentUser=user;try{currentUser=user;}catch(_){}
  if($('auth-pass'))$('auth-pass').value='';if($('auth-pass-confirm'))$('auth-pass-confirm').value='';
  window.applyUserSession?.();window.switchTab?.('menu');
  if(user.must_change_password)setTimeout(()=>alert('كلمة المرور الحالية محددة ككلمة مؤقتة. تواصل مع المالك لإكمال تغييرها قبل استخدام الحساب.'),150);
  return true;
 };
 window.v53OpenWorkerActivation=function(){
  if(!sb?.auth||!navigator.onLine){alert('تفعيل حساب العامل يحتاج اتصالاً بالإنترنت.');return false;}
  let modal=$('v53-worker-activation');
  if(!modal){modal=document.createElement('div');modal.id='v53-worker-activation';modal.style.cssText='position:fixed;inset:0;z-index:65010;background:#000e;display:none;align-items:center;justify-content:center;padding:12px;direction:rtl';
   modal.innerHTML=`<section style="width:min(100%,440px);max-height:94vh;overflow:auto;background:#101827;color:#fff;border:1.5px solid #d4af37;border-radius:18px;padding:16px"><h3 style="color:#f5d76e;font-weight:900;text-align:center;font-size:18px">تفعيل حساب العامل</h3><p style="font-size:11px;line-height:1.8;color:#cbd5e1;margin:8px 0">هذه الشاشة خاصة بالعامل الذي أنشأ له المالك سجلاً وأعطاه رقم العامل ورمز التفعيل. لن يظهر هذا الخيار للعملاء.</p><input id="v53-act-phone" class="v45-field" inputmode="tel" placeholder="رقم الهاتف المسجل لدى الإدارة"><input id="v53-act-email" class="v45-field" type="email" autocomplete="email" placeholder="البريد الإلكتروني للعامل"><input id="v53-act-code" class="v45-field" placeholder="رقم العامل W-000000" autocomplete="off"><input id="v53-act-invite" class="v45-field" placeholder="رمز التفعيل السري من الإدارة" autocomplete="off"><input id="v53-act-password" class="v45-field" type="password" autocomplete="new-password" placeholder="كلمة المرور الجديدة (8 خانات على الأقل)"><input id="v53-act-confirm" class="v45-field" type="password" autocomplete="new-password" placeholder="تأكيد كلمة المرور"><p id="v53-act-status" class="v45-note" aria-live="polite"></p><button id="v53-act-submit" type="button" class="v45-btn v45-primary">تفعيل حسابي</button><button id="v53-act-close" type="button" class="v45-btn">إغلاق</button></section>`;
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
   window.v53StoreWorkerSession(created.data.user,result.data.worker,created.data.session);
   $('v53-worker-activation').style.display='none';say('تم تفعيل الحساب وربطه بالفرع بنجاح.');alert('تم تفعيل حساب العامل. في المرات القادمة استخدم شاشة الدخول العامة برقم الهاتف أو البريد وكلمة المرور.');
  }catch(error){say(error?.message||'تعذر تفعيل حساب العامل. لم يتم تأكيد النجاح.',true);}
  finally{button.disabled=false;button.textContent='تفعيل حسابي';}
 }
})();
