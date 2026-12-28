/* V55 international customer phone dial-code picker. Static, offline, no external library. */
(function(){
'use strict';
const raw = `AF|93;AC|247;AL|355;DZ|213;AS|1684;AD|376;AO|244;AI|1264;AG|1268;AR|54;AM|374;AW|297;AU|61;AT|43;AZ|994;BS|1242;BH|973;BD|880;BB|1246;BY|375;BE|32;BJ|229;BZ|501;BM|1441;BO|591;BA|387;BW|267;BR|55;BN|673;BT|975;BG|359;BF|226;BI|257;KH|855;CM|237;CA|1;CV|238;KY|1345;CF|236;TD|235;CL|56;CN|86;CO|57;KM|269;CG|242;CD|243;CK|682;CR|506;HR|385;CU|53;CW|599;CY|357;CZ|420;DK|45;DJ|253;DM|1767;DO|1809;DO|1829;DO|1849;EC|593;EG|20;SV|503;GQ|240;ER|291;EE|372;ET|251;FO|298;FJ|679;FI|358;FR|33;GF|594;PF|689;GA|241;GM|220;GE|995;DE|49;GH|233;GI|350;GR|30;GL|299;GD|1473;GP|590;GU|1671;GT|502;GN|224;GW|245;GY|592;HT|509;HN|504;HK|852;HU|36;IS|354;IN|91;ID|62;IR|98;IQ|964;IE|353;IL|972;IT|39;JM|1876;JM|1658;JP|81;JE|44;JO|962;KZ|7;KE|254;KI|686;KR|82;KP|850;XK|383;KW|965;KG|996;LA|856;LV|371;LB|961;LS|266;LR|231;LY|218;LI|423;LT|370;LU|352;MO|853;MG|261;MW|265;MY|60;MV|960;ML|223;MT|356;MH|692;MQ|596;MR|222;MU|230;MX|52;FM|691;MD|373;MC|377;MN|976;ME|382;MS|1664;MA|212;MZ|258;MM|95;NA|264;NR|674;NP|977;NL|31;NC|687;NZ|64;NI|505;NE|227;NG|234;NU|683;NF|672;MK|389;NO|47;OM|968;PK|92;PW|680;PS|970;PA|507;PG|675;PY|595;PE|51;PH|63;PL|48;PT|351;PR|1787;PR|1939;QA|974;RE|262;RO|40;RU|7;RW|250;BL|590;SH|290;KN|1869;LC|1758;MF|590;PM|508;VC|1784;WS|685;SM|378;ST|239;SA|966;SN|221;RS|381;SC|248;SL|232;SG|65;SX|1721;SK|421;SI|386;SB|677;SO|252;ZA|27;SS|211;ES|34;LK|94;SD|249;SR|597;SZ|268;SE|46;CH|41;CI|225;SY|963;TW|886;TJ|992;TZ|255;TH|66;TL|670;TG|228;TK|690;TO|676;TT|1868;TN|216;TR|90;TM|993;TC|1649;TV|688;UG|256;UA|380;AE|971;GB|44;US|1;UY|598;UZ|998;VU|678;VA|39;VA|379;VE|58;VN|84;VG|1284;VI|1340;WF|681;EH|212;YE|967;ZM|260;ZW|263;AX|358;IO|246;CC|61;CX|61;FK|500;GG|44;IM|44;YT|262;MP|1670;PN|64;GS|500;SJ|47;MF|590;BQ|599;AQ|672`;
const names={
 YE:'اليمن',AL:'ألبانيا',BN:'بروناي دار السلام',KG:'قيرغيزستان',TJ:'طاجيكستان',TM:'تركمانستان',AC:'جزيرة أسينشن',BJ:'بنين',CI:'ساحل العاج',SA:'السعودية',AE:'الإمارات',OM:'عُمان',QA:'قطر',KW:'الكويت',BH:'البحرين',EG:'مصر',JO:'الأردن',IQ:'العراق',PS:'فلسطين',LB:'لبنان',SY:'سوريا',SD:'السودان',SO:'الصومال',DJ:'جيبوتي',ER:'إريتريا',ET:'إثيوبيا',TR:'تركيا',IR:'إيران',IN:'الهند',PK:'باكستان',BD:'بنغلاديش',MY:'ماليزيا',ID:'إندونيسيا',CN:'الصين',JP:'اليابان',KR:'كوريا الجنوبية',PH:'الفلبين',TH:'تايلاند',SG:'سنغافورة',AU:'أستراليا',NZ:'نيوزيلندا',GB:'المملكة المتحدة',US:'الولايات المتحدة',CA:'كندا',DE:'ألمانيا',FR:'فرنسا',IT:'إيطاليا',ES:'إسبانيا',NL:'هولندا',BE:'بلجيكا',CH:'سويسرا',SE:'السويد',NO:'النرويج',DK:'الدنمارك',FI:'فنلندا',IE:'أيرلندا',GR:'اليونان',PT:'البرتغال',RU:'روسيا',UA:'أوكرانيا',BR:'البرازيل',AR:'الأرجنتين',MX:'المكسيك',ZA:'جنوب أفريقيا',NG:'نيجيريا',KE:'كينيا',GH:'غانا',MA:'المغرب',DZ:'الجزائر',TN:'تونس',LY:'ليبيا',AF:'أفغانستان',AM:'أرمينيا',AZ:'أذربيجان',GE:'جورجيا',KZ:'كازاخستان',UZ:'أوزبكستان',NP:'نيبال',LK:'سريلانكا',MV:'المالديف',MM:'ميانمار',KH:'كمبوديا',LA:'لاوس',VN:'فيتنام',TW:'تايوان',HK:'هونغ كونغ',MO:'ماكاو',FJ:'فيجي',PG:'بابوا غينيا الجديدة',IS:'آيسلندا',PL:'بولندا',RO:'رومانيا',AT:'النمسا',CZ:'التشيك',HU:'المجر',BG:'بلغاريا',HR:'كرواتيا',RS:'صربيا',SI:'سلوفينيا',SK:'سلوفاكيا',LT:'ليتوانيا',LV:'لاتفيا',EE:'إستونيا',CY:'قبرص',MT:'مالطا',LU:'لوكسمبورغ',MC:'موناكو',LI:'ليختنشتاين',AD:'أندورا',SM:'سان مارينو',VA:'الفاتيكان',CU:'كوبا',CL:'تشيلي',CO:'كولومبيا',PE:'بيرو',VE:'فنزويلا',EC:'الإكوادور',BO:'بوليفيا',PY:'باراغواي',UY:'أوروغواي',CR:'كوستاريكا',PA:'بنما',GT:'غواتيمالا',HN:'هندوراس',SV:'السلفادور',NI:'نيكاراغوا',DO:'جمهورية الدومينيكان',JM:'جامايكا',TT:'ترينيداد وتوباغو',BS:'البهاما',BB:'بربادوس',BZ:'بليز',GY:'غيانا',SR:'سورينام',AG:'أنتيغوا وبربودا',DM:'دومينيكا',GD:'غرينادا',KN:'سانت كيتس ونيفيس',LC:'سانت لوسيا',VC:'سانت فنسنت والغرينادين',PG:'بابوا غينيا الجديدة',MZ:'موزمبيق',ZM:'زامبيا',ZW:'زيمبابوي',UG:'أوغندا',TZ:'تنزانيا',RW:'رواندا',BI:'بوروندي',SN:'السنغال',SL:'سيراليون',GM:'غامبيا',GN:'غينيا',GW:'غينيا بيساو',ML:'مالي',NE:'النيجر',TD:'تشاد',CM:'الكاميرون',CF:'أفريقيا الوسطى',GA:'الغابون',CG:'الكونغو',CD:'الكونغو الديمقراطية',CI:'ساحل العاج',BF:'بوركينا فاسو',TG:'توغو',BJ:'بنين',AO:'أنغولا',NA:'ناميبيا',BW:'بوتسوانا',LS:'ليسوتو',SZ:'إسواتيني',MG:'مدغشقر',MU:'موريشيوس',SC:'سيشل',KM:'جزر القمر',CV:'الرأس الأخضر',MR:'موريتانيا',GQ:'غينيا الاستوائية',SS:'جنوب السودان',ST:'ساو تومي وبرينسيبي',LR:'ليبيريا',MW:'ملاوي',ER:'إريتريا'
};
const OIC_ISO = new Set('AF AL DZ AZ BH BD BJ BN BF CM TD KM CI DJ EG GA GM GN GW GY ID IR IQ JO KZ KW KG LB LY MY MV ML MR MA MZ NE NG OM PK PS QA SA SN SL SO SD SR SY TJ TG TN TR TM UG AE UZ YE'.split(' '));
function flag(iso){return String.fromCodePoint(...String(iso).toUpperCase().split('').map(c=>127397+c.charCodeAt(0)));}
const seenRows=new Set();const rows=raw.split(';').map(x=>x.split('|')).filter(x=>x.length===2).filter(([iso,code])=>OIC_ISO.has(iso)).filter(([iso,code])=>{const key=iso+'|'+code;if(seenRows.has(key))return false;seenRows.add(key);return true;}).map(([iso,code])=>({iso,code,name:names[iso]||(()=>{try{return new Intl.DisplayNames(['ar'],{type:'region'}).of(iso)||iso;}catch(_){return iso;}})()}));
window.v55CountryPolicy={name:'OIC-57',requestedCount:57,availableCount:rows.length,display:'اسم الدولة + رمز الاتصال',isoCodes:[...OIC_ISO]};
rows.sort((a,b)=>a.iso==='YE'?-1:b.iso==='YE'?1:a.name.localeCompare(b.name,'ar'));
const dialCodes=[...new Set(rows.map(x=>String(x.code)))].sort((a,b)=>b.length-a.length);
function digitsOnly(value){return String(value||'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/\D/g,'');}
function supportedInternational(digits){
 const code=dialCodes.find(candidate=>digits.startsWith(candidate));
 if(!code)return '';
 const national=digits.slice(code.length);
 if(national.length<8||digits.length>15)return '';
 // +7 is shared internationally; only Kazakhstan ranges are accepted here (6xx/7xx), not Russian +7 ranges.
 if(code==='7'&&!/^[67]/.test(national))return '';
 return '+'+digits;
}
function compose(value,selectId){
 const rawValue=String(value||'').trim();
 if(!rawValue||rawValue.includes('@'))return rawValue;
 let digits=digitsOnly(rawValue);
 if(!digits)return '';
 if(rawValue.startsWith('+'))return supportedInternational(digits);
 if(digits.startsWith('00'))return supportedInternational(digits.slice(2));
 // Unprefixed digits belong to the selected country. Guessing any calling code from the first digit
 // misreads Yemeni mobile numbers such as 777123456 as an international +7 number.
 // Use + / 00 for a different country, or paste the selected country's code explicitly.

 const selected=document.getElementById(selectId);
 const code=String(selected?.value||'967');
 const iso=String(selected?.selectedOptions?.[0]?.dataset?.iso||'YE').toUpperCase();
 if(!rows.some(row=>row.iso===iso&&String(row.code)===code))return '';
 if(digits.startsWith(code)&&digits.length>code.length+7){const full=supportedInternational(digits);if(full)return full;}
 if(!['IT','VA'].includes(iso))digits=digits.replace(/^0+/, '');
 if(digits.length<9||digits.length>15||digits.length+code.length>15)return '';
 return '+'+code+digits;
}

function normalizePhoneInput(value,selectId){
 const composed=compose(value,selectId);
 if(!composed||composed.includes('@'))return '';
 let digits=digitsOnly(composed);
 if(digits.startsWith('00'))digits=digits.slice(2);
 if(digits.length>=9&&digits.length<=15)return digits;
 return '';
}
function ensurePicker(inputId,selectId,labelText,hintText){
 const input=document.getElementById(inputId);if(!input)return;
 const existing=document.getElementById(selectId);
 if(existing&&existing.dataset.v5490Inline==='1')return;
 const wrap=document.createElement('div');wrap.id=selectId+'-wrap';wrap.dir='rtl';wrap.style.cssText='margin:0 0 8px 0;text-align:right;width:100%';
 const label=document.createElement('label');label.htmlFor=inputId;label.textContent=labelText;label.style.cssText='display:block;color:#fbbf24;font-size:12px;font-weight:800;margin:0 0 5px';
 const row=document.createElement('div');row.style.cssText='display:flex;direction:rtl;gap:6px;align-items:stretch;width:100%';
 let select=existing;
 if(!select){select=document.createElement('select');select.id=selectId;for(const rowData of rows){const o=document.createElement('option');o.value=rowData.code;o.dataset.iso=rowData.iso;o.textContent=`${flag(rowData.iso)} ${rowData.name} (+${rowData.code})`;o.title=`${rowData.name} (+${rowData.code})`;if(rowData.iso==='YE')o.selected=true;select.appendChild(o);}}
 select.dataset.v5490Inline='1';select.className='v55-country-inline-select';select.style.cssText='flex:0 0 40%;min-width:0;max-width:44%;background:#111827;color:#fff;border:1px solid rgba(212,175,55,.65);border-radius:12px;padding:10px 7px;font-size:12px;font-weight:800;line-height:1.5;white-space:normal';select.setAttribute('aria-label',labelText);
 const parent=input.parentElement;
 const existingPrefix=input.dataset.v55CountryPrefix||'';
 let initial=String(input.value||'').trim();
 const selectedCode=String(select.value||'967');
 const currentDigits=digitsOnly(initial);
 if(!initial)initial='+'+selectedCode+' ';
 else if(!initial.startsWith('+')&&!initial.startsWith('00'))initial='+'+selectedCode+' '+initial;
 input.value=initial;
 input.dataset.v55CountryPrefix='+'+selectedCode;
 input.placeholder='+'+selectedCode+' 7XXXXXXXX';input.maxLength=22;input.setAttribute('autocomplete','tel');input.setAttribute('inputmode','tel');input.className=(input.className||'')+' v55-country-inline-input';
 input.style.cssText=(input.style.cssText||'')+';flex:1 1 0;width:100%;min-width:0;max-width:none;background:#090f1b;color:#fff;border:1px solid rgba(212,175,55,.55);border-radius:12px;padding:10px 12px;font-size:14px;font-weight:800;direction:ltr;text-align:left;box-sizing:border-box';
 if(parent){parent.insertBefore(wrap,input);}
 wrap.append(label,row);row.append(input,select);
 const hint=document.createElement('small');hint.textContent=hintText;hint.style.cssText='display:block;color:#cbd5e1;font-size:10px;margin-top:4px';wrap.appendChild(hint);
 select.addEventListener('change',()=>{
   const oldPrefix=input.dataset.v55CountryPrefix||'';
   let raw=String(input.value||'').trim();
   let digits=digitsOnly(raw);
   const oldDigits=digitsOnly(oldPrefix);
   if(oldDigits&&digits.startsWith(oldDigits))digits=digits.slice(oldDigits.length);
   else if(raw.startsWith('+')||raw.startsWith('00'))digits='';
   const next='+'+String(select.value||'967');
   input.dataset.v55CountryPrefix=next;
   input.placeholder=next+' 7XXXXXXXX';
   input.value=next+(digits?' '+digits:' ');
   input.focus();
   try{input.setSelectionRange(input.value.length,input.value.length);}catch(_){}
 });
 input.addEventListener('focus',()=>{if(!String(input.value||'').trim())input.value=input.dataset.v55CountryPrefix+' ';});
}
function ensure(){
 ensurePicker('auth-phone','v55-phone-country','الدولة العربية / الإسلامية ورمز الاتصال','اختر دولة عربية أو إسلامية فقط، ثم اكتب الرقم المحلي أو الصق رقمها الدولي.');
 ensurePicker('c-phone','v55-checkout-country','الدولة العربية / الإسلامية لرقم التواصل','الأرقام المسموحة من الدول العربية والإسلامية فقط.');
 ensurePicker('v54-recovery-phone','v55-recovery-country','دولة رقم الاستعادة','اختر دولة عربية أو إسلامية مرتبطة بحسابك.');
 ensurePicker('v54-verify-phone','v55-verify-country','دولة رقم التحقق','استخدم الدولة نفسها ورقم الهاتف الذي طلبت به الاستعادة.');
}
window.v55ComposePhone=(value,selectId)=>compose(value,selectId||'v55-phone-country');
window.v55ComposeCustomerPhone=value=>compose(value,'v55-phone-country');
window.v55ComposeCheckoutPhone=value=>compose(value,'v55-checkout-country');
window.v55NormalizePhoneInput=(value,selectId)=>normalizePhoneInput(value,selectId||'v55-phone-country');
window.v55CountryRows=rows.map(x=>({iso:x.iso,code:x.code,name:x.name}));
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ensure,{once:true});else ensure();
window.addEventListener('load',ensure,{once:true});
if(typeof MutationObserver==='function'){const observer=new MutationObserver(()=>ensure());observer.observe(document.documentElement,{childList:true,subtree:true});}
})();
