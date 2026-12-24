/* Al-Mutamayiz Al-Aseel — Phase 2 service assistant runtime, 53.28
   Local-first. Uses the live menu/cart/customer-order data already loaded by the app.
   No external AI service, new database table, or credential is required. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const api = () => window.v31V22API || null;
  const normalize = (value) => String(value ?? '')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ؤئ]/g, 'ء')
    .replace(/[\u064B-\u065F\u0670ـ]/g, '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[؟?!.,،؛:()\[\]{}]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const isEnglish = () => {
    const lang = api()?.getLanguage?.() || document.documentElement.lang || 'ar';
    return /^en/i.test(String(lang));
  };
  const tr = (ar, en) => isEnglish() ? en : ar;
  const menuItems = () => {
    try { return (api()?.getMenu?.() || []).filter(x => x && x.id != null && (String(x.category||'') !== 'ramadan-day' || window.v37GetRamadanDayOpen?.() === true)); }
    catch (_) { return []; }
  };
  const messages = () => $('bot-msgs');

  // A compact offline Yemeni-Arabic phrase bank (325 unique terms and variants). These are
  // normalization/intent hints, not an external AI model and never override live menu data.
  const YEMENI_DIALECT = {
    order: `اشتي اشتيه اشتيها اشتيكم اشتيلي اشتي لنا اريد ابغى ابغا ابي باطلب بطلب اطلب طلب هات هاتلي جيب جيبلي جهز جهزلي سوي سووا اعمل اعملي ضيف اضيف ضيفلي زيد زود حط حطلي زبط زبطلي اعطني عطيني ناولني ارسل ارسللي ارسلوا جهزوا خلوا لي خذلي باخذ خذو لي ابغاها ابغاه باشتري اشتري اشتريلي لو سمحت لو تكرمت ممكن بالله عليك بالله خلي معك معاكم معكم خاور معكم خابر معكم اشتي من عندكم ابغى من عندكم اريد من عندكم` .split(/\s+/),
    inquiry: `ايش اش اش عندكم ايش معكم وش معكم وش عندكم ايش الموجود الموجود عندكم الموجود اليوم عندكم اليوم معكم اليوم ايش تنصحوني تنصحني رشحلي اختار لي اختارلي ايش الافضل الافضل احسن شيء اطيب شيء طيب عندكم كم بكم قديش بشحال كم السعر سعره حسابه الحساب كم الحساب` .split(/\s+/),
    greeting: `السلام عليكم وعليكم السلام سلام عليكم سلام هلا هلا والله مرحبا مرحبتين يا مرحبا اهلا اهلا وسهلا حياك الله حياكم الله يا هلا صباح الخير صباح النور مساك الله بالخير مساء الخير مساء النور كيف الحال كيفك كيفكم شخبارك شخباركم علومك علومكم الله يصبحك الله يمسيك` .split(/\s+/),
    breakfast: `صبوح صبوحكم فطور فطورنا افطار افطر فطوركم معكم فطور معكم صبوح صبوحه فطور الصباح صبح صباحي` .split(/\s+/),
    quantity: `واحد واحده وحده اثنين ثنتين اثنينه ثنتين ثلاث ثلاثه ثلاثة اربع اربعه اربعة خمس خمسه خمسة ست سته ستة سبع سبعه سبعة ثمان ثمانيه ثمانية تسع تسعه تسعة عشر عشره عشرة حبه حبتين حبات قطعه قطعتين قطع نفر نفرين صحن صحون سندوتش سندوتشين ساندوتش سندويتش سندويتشين` .split(/\s+/),
    food: `طعمية طعميه فلافل فلافله فلافلنا طعمية حبوب حمص قرص اقراص قرصين رغيف رغيفين خبز روتي عيش خبزه خبزتين بطاط بطاطس بطاطا شيبس شبس شيبزي شيبسي اصابع اصابع بطاطس بطاطا مقلية بطاطس مقلية بطاط مقلي مقليات بيض بيضه بيضتين جبن جبنه جبنتين شاهي شاي شاهي احمر شاهي حليب شاي حليب عصير ماء صوص صلصه كاتشب ثوميه سحاوق سحاوق عدني بسباس شطه فلفل حار كمون ملح بهارات` .split(/\s+/),
    politeness: `لو سمحت لو تكرمت بالله عليك بعد اذنك عافاك الله الله يعافيك مشكور مشكوره شكرا تسلم تسلمي تسلموا يعطيك العافيه يعطيكم العافيه ما قصرت ما قصرتوا جزاك الله خير بارك الله فيك الله يبارك فيك حباب حبابين ذوقك` .split(/\s+/),
    local: `الحين دحين دحينك الان ذلحين عاد خلاص تمام ماشي ابشر ابشري حاضر ايوه ايوه ايوا ايوه تمام اوكي اوك طيب زين تمامين بكره امس اليوم باكر قريب بعيد جنب جوار مقابل شارع منطقه حاره مشوار مشاوير سريع مستعجل عالسريع بسرعه عادي هادي` .split(/\s+/),
    status: `طلب طلبي طلباتي طلبيه اوردر اوردراتي جاهز جهز قيد الانتظار قيد التجهيز وصل وصلني اتاخر تاخر متى يوصل متى يجهز وين طلبي وين الطلب رقم الطلب` .split(/\s+/),
    delivery: `توصيل دليفري يوصل وصل توصيله رسوم رسومه مسافه بعيد قريب عنوان بيتي البيت الموقع لوكيشن خريطه خرائط استلام استلم استلامي استلام محلي الفرع فرعي` .split(/\s+/)
  };
  const YEMENI_ALL = [...new Set(Object.values(YEMENI_DIALECT).flat())];
  window.__ASEEL_YEMENI_DIALECT_WORDS__ = YEMENI_ALL;

  function scrollChatToBottom() {
    const box = messages();
    if (!box) return;
    requestAnimationFrame(() => {
      box.scrollTop = box.scrollHeight;
      requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
    });
  }

  function addMessage(content, type = 'bot', html = false) {
    const box = messages();
    if (!box) return null;
    const node = document.createElement('div');
    node.className = type === 'user'
      ? 'bg-amber-500/25 border border-amber-500/40 p-2.5 rounded-2xl text-white text-left shadow v53-chat-user'
      : 'bg-[#17223b] border border-amber-500/30 p-3 rounded-2xl text-amber-100 leading-relaxed shadow v53-chat-reply';
    if (html) node.innerHTML = String(content);
    else node.textContent = String(content ?? '');
    box.appendChild(node);
    scrollChatToBottom();
    return node;
  }

  function addActionButton(label, action, style = 'gold') {
    const cls = style === 'green'
      ? 'bg-emerald-700 text-white border-emerald-500'
      : 'bg-amber-400 text-black border-amber-300';
    return `<button type="button" class="${cls} border rounded-xl px-3 py-2 text-[11px] font-black mt-2 ml-1" onclick="${action}">${esc(label)}</button>`;
  }

  function isOrderIntent(query) {
    const q = normalize(query);
    return /(اشتي|ابي|اريد|ابغى|ابغا|هات|جيب|اعطني|اعطيني|جهز|اطلب|طلب|ضيف|اضف|حط|زود|خاور معكم|add|order|want|give me)/i.test(q)
      || YEMENI_DIALECT.order.some(word => word.length > 2 && q.includes(normalize(word)));
  }
  function isPriceQuestion(query) {
    const q = normalize(query);
    return /(بكم|كم سعر|سعر|الاسعار|اسعار|كم قيمه|how much|price|cost)/i.test(q);
  }
  function parseQuantity(query, matchedItem) {
    let q = normalize(query);
    if (matchedItem?.name) q = q.replace(normalize(matchedItem.name), ' ');
    let m = q.match(/(?:عدد|كميه|مرات|x|×)\s*(\d{1,2})/i)
      || q.match(/(?:اشتي|ابي|اريد|ابغى|اطلب|هات|اعطني|ضيف|اضف|حط)\s*(\d{1,2})(?=\s|$)/i)
      || q.match(/(?:^|\s)(\d{1,2})\s*(?:حبه|حبات|قطعه|قطع|سندوتش|ساندوتش|ساندويتش|صحن|صحون|وجبه|وجبات)(?:\s|$)/i)
      || q.match(/(?:حبتين|قطعتين|سندوتشين)/);
    if (m) {
      if (m[0] === 'حبتين' || m[0] === 'قطعتين' || m[0] === 'سندوتشين') return 2;
      const n = Number(m[1]);
      return Number.isFinite(n) ? Math.max(1, Math.min(99, n)) : 1;
    }
    const words = [['ثلاث', 3], ['ثلاثه', 3], ['ثلاثة', 3], ['اربعه', 4], ['خمسه', 5], ['ست', 6], ['سبعه', 7], ['ثمانيه', 8], ['تسعه', 9], ['عشره', 10], ['واحد', 1], ['واحده', 1], ['حبتين', 2]];
    const found = words.find(([word]) => q.includes(word));
    return found ? found[1] : 1;
  }

  const aliases = [
    ['فلافل', ['فلافل', 'فلافلة', 'طعمية', 'طعميه', 'فلافل', 'falafel', 'taameya']],
    ['سندوتش', ['سندوتش', 'ساندوتش', 'ساندويتش', 'صامولي', 'sandwich']],
    ['شيبس', ['شيبس', 'شبس', 'شيبزي', 'شيبسي', 'بطاطس مقلية', 'بطاطا مقلية', 'اصابع بطاطس', 'أصابع بطاطس', 'بطاط مقلي', 'بطاطس مقلي', 'fries', 'chips', 'crisps']],
    ['خبز', ['خبز', 'رغيف', 'رغيفين', 'روتي', 'عيش', 'bread']],
    ['بطاط', ['بطاط', 'بطاطس', 'بطاطا', 'potato']],
    ['بيض', ['بيض', 'بيضة', 'egg']],
    ['جبن', ['جبن', 'جبنة', 'cheese']],
    ['ماكس', ['ماكس', 'max']],
    ['مدهش', ['مدهش', 'مدهش']],
    ['شاي', ['شاي', 'شاهي', 'tea']],
    ['صحن', ['صحن', 'صحون', 'plate', 'plates']],
    ['صوص', ['صوص', 'صلصة', 'كاتشب', 'ثومية', 'سحاوق', 'sauce']]
  ];

  function findCandidates(query) {
    const q = normalize(query);
    const items = menuItems();
    if (!q || !items.length) return [];
    if (/(صبوح|صبوحه|فطور|افطار|معكم فطور)/.test(q)) {
      const breakfast = items.filter(item => !item.isUnavailable && /(بيض|فلافل|طعمية|سندوتش|خبز|بطاط|طعمية)/.test(normalize(`${item.name||''} ${item.description||''} ${item.category||''}`)));
      if (breakfast.length) return breakfast.slice(0, 10);
    }
    const exact = items.filter(item => {
      const name = normalize(item.name);
      return name.length > 2 && q.includes(name);
    });
    if (exact.length) return exact.slice(0, 20);

    const alias = aliases.find(([, words]) => words.some(word => q.includes(normalize(word))));
    if (!alias) {
      const tokens = q.split(' ').filter(x => x.length >= 3 && !['اشتي','اريد','ابي','ابغى','سعر','بكم','كم','طلب','اطلب','منيو'].includes(x));
      if (!tokens.length) return [];
      return items.filter(item => tokens.some(token => normalize(`${item.name} ${item.description || ''}`).includes(token))).slice(0, 12);
    }

    let matches = items.filter(item => {
      const text = normalize(`${item.name || ''} ${item.description || ''} ${item.category || ''}`);
      return alias[1].some(word => text.includes(normalize(word)));
    });

    // Keep the customer's chosen form (plate / sandwich) rather than returning every related food.
    if (q.includes('صحن') || q.includes('صحون')) {
      const narrowed = matches.filter(item => /صحن|صحون/.test(normalize(item.name)));
      if (narrowed.length) matches = narrowed;
    } else if (q.includes('سندوتش') || q.includes('ساندوتش') || q.includes('ساندويتش') || q.includes('sandwich')) {
      const narrowed = matches.filter(item => /سندوتش|ساندوتش|ساندويتش/.test(normalize(item.name)));
      if (narrowed.length) matches = narrowed;
    }
    const money = q.match(/(?:^|\s)(\d{2,5})\s*(?:ريال|ر\.ي|yer)?(?:\s|$)/);
    if (money && isPriceQuestion(q)) {
      const samePrice = matches.filter(item => Number(item.price) === Number(money[1]));
      if (samePrice.length) matches = samePrice;
    }
    return matches.slice(0, 20);
  }

  function currentUserOrders() {
    const user = api()?.getCurrentUser?.() || null;
    const rows = api()?.getOrders?.() || [];
    if (!Array.isArray(rows)) return [];
    if (user?.role === 'customer') {
      const phone = normalize(String(user.phone || '').replace(/\D/g, ''));
      const uid = String(user.user_id || user.auth_user_id || '');
      return rows.filter(row => (phone && normalize(String(row.userPhone || row.customerPhone || '').replace(/\D/g, '')) === phone)
        || (uid && String(row.userId || row.user_id || '') === uid));
    }
    if (!user) {
      const phone = String($('c-phone')?.value || '').replace(/\D/g, '');
      if (!phone) return [];
      return rows.filter(row => row.isGuestDevice === true && String(row.userPhone || row.customerPhone || '').replace(/\D/g, '') === phone);
    }
    return [];
  }

  function statusText(order) {
    const raw = String(order.statusArabic || order.status || '').toLowerCase();
    if (/deliver|تم التوصيل|تم التسليم/.test(raw)) return tr('تم التوصيل أو التسليم', 'Delivered');
    if (/prepar|تجهيز|تحضير/.test(raw)) return tr('قيد التجهيز', 'Preparing');
    if (/cancel|ملغي|مرفوض/.test(raw)) return tr('ملغي أو مرفوض', 'Cancelled / declined');
    if (/ready|جاهز/.test(raw)) return tr('جاهز للاستلام', 'Ready');
    return tr('قيد الانتظار أو المراجعة', 'Pending / under review');
  }

  function handleOrderQuestion(query) {
    const q = normalize(query);
    const codeMatch = String(query).toUpperCase().match(/T\s*[-–]?\s*(\d{4,8})/);
    const rows = currentUserOrders().sort((a, b) => new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0));
    if (codeMatch) {
      const digits = codeMatch[1];
      const row = rows.find(x => String(x.orderCode || x.order_code || x.orderNum || '').replace(/\D/g, '').endsWith(digits));
      if (!row) {
        addMessage(tr('لم أجد هذا الرقم ضمن طلبات حسابك أو طلبات هذا الجهاز. تأكد من تسجيل الدخول بالرقم الذي أرسلت به الطلب.', 'I could not find that order in your account or this device. Check that you are signed in with the phone used for the order.'));
        return true;
      }
      addMessage(`${tr('الطلب', 'Order')} ${esc(row.orderCode || row.order_code || row.orderNum || digits)}: ${statusText(row)}. ${esc(row.statusArabic || '')}`);
      return true;
    }
    if (/(طلباتي|طلبي|وين الطلب|حاله الطلب|تتبع الطلب|الطلبات|order status|my order|track order)/.test(q)) {
      if (!rows.length) {
        addMessage(tr('لعرض طلباتك، سجّل الدخول بحساب العميل أولاً أو أدخل رقم هاتفك في صفحة السلة إذا كان الطلب ضيفاً على هذا الجهاز.', 'Sign in as a customer to review your orders. For a guest order on this device, enter the same phone number in the cart.'));
        return true;
      }
      const html = rows.slice(0, 5).map(row => `<div class="border-b border-amber-500/20 py-2"><b>${esc(row.orderCode || row.order_code || row.orderNum || 'طلب')}</b> — ${esc(statusText(row))}<div class="text-[10px] text-slate-300">${esc(row.itemsSummary || '')}</div></div>`).join('');
      addMessage(`<b>${tr('آخر طلباتك المسجلة على هذا الجهاز/الحساب:', 'Your recent orders on this account/device:')}</b><div class="max-h-48 overflow-y-auto mt-2">${html}</div>${addActionButton(tr('فتح صفحة طلباتي', 'Open my orders'), "window.switchTab?.('orders')")}`, 'bot', true);
      return true;
    }
    return false;
  }

  function renderItemChoices(items, quantity, intent) {
    const html = items.map(item => {
      const name = esc(item.name || 'صنف');
      const price = Number(item.price) > 0 ? `${Number(item.price)} ${tr('ريال', 'YER')}` : tr('حسب الطلب', 'Price on request');
      const unavailable = item.isUnavailable === true;
      const label = unavailable ? tr('غير متوفر', 'Unavailable') : (intent ? tr('أضف للسلة', 'Add to cart') : tr('اختيار الصنف', 'Choose item'));
      return `<div class="border border-amber-500/25 rounded-xl p-2 my-1 bg-black/20"><div class="font-black">${name}</div><div class="text-[10px] text-amber-300">${esc(price)}${unavailable ? ' · ' + tr('غير متوفر حالياً', 'Currently unavailable') : ''}</div><button type="button" ${unavailable ? 'disabled' : ''} onclick="window.v53BotSelectItem('${esc(item.id)}',${Number(quantity) || 1})" class="${unavailable ? 'bg-gray-700 text-gray-400' : 'bg-amber-400 text-black'} rounded-lg px-3 py-2 mt-2 text-[11px] font-black">${label}</button></div>`;
    }).join('');
    addMessage(`${items.length > 1 ? tr('وجدت أكثر من صنف مطابق. اختر المطلوب:', 'I found several matching items. Choose one:') : tr('هذا الصنف موجود في المنيو:', 'This item is on the menu:')}<div class="mt-2">${html}</div>`, 'bot', true);
  }

  function addSelectedItem(item, quantity) {
    if (!item) return;
    if (item.isUnavailable === true) {
      addMessage(tr('هذا الصنف غير متوفر حالياً، ولم أضفه إلى السلة.', 'This item is currently unavailable and was not added to the cart.'));
      return;
    }
    const price = Number(item.price);
    const itemTerms = `${String(item.name || '')} ${String(item.description || '')}`;
    const variableAmount = !Number.isFinite(price) || price <= 0 || /100\s*ريال\s*(?:وما\s*فوق|فما\s*فوق)|من\s*100\s*ريال\s*وما\s*فوق/.test(itemTerms);
    if (variableAmount) {
      try { api()?.configureItem?.(item.id, quantity); }
      catch (_) { /* handled below */ }
      const minimum = Number.isFinite(price) && price > 0 ? price : 1;
      addMessage(tr(`هذا الصنف سعره حسب الطلب. فتحت تفاصيله لتكتب المبلغ الذي تقترحه${minimum > 1 ? ` (من ${minimum} ريال فما فوق)` : ''}، والإدارة تؤكد السعر قبل التجهيز. لم أضفه بسعر صفر.`, `This item has a variable price. I opened its details so you can enter your proposed amount${minimum > 1 ? ` (minimum ${minimum} YER)` : ''}. Management confirms it before preparation; I did not add it at zero.`));
      return;
    }
    const count = Math.max(1, Math.min(99, Number(quantity) || 1));
    const configure = api()?.configureItem;
    if (typeof configure === 'function') {
      try { configure(item.id, count); } catch (_) { /* report below */ }
      const modal = root.document?.getElementById('v22-item-modal');
      if (modal && !modal.classList.contains('hidden')) {
        addMessage(`${tr('فتحت لك تجهيز', 'Opened options for')} <b>${esc(item.name)}</b> (${count}).<br>${tr('اختر الإضافات المجانية والمدفوعة التي تريدها، ثم اضغط «إضافة إلى السلة».', 'Choose the free and paid add-ons you want, then press Add to cart.')}<br>${addActionButton(tr('افتح السلة', 'Open cart'), "window.switchTab?.(\x27cart\x27)", 'green')}`, 'bot', true);
        return;
      }
    }
    const ok = api()?.addBotItem?.(item.id, quantity);
    if (!ok) {
      addMessage(tr('لم أتمكن من فتح خيارات الصنف. افتح المنيو وجرب زر الإضافة هناك.', 'I could not open the item options. Open the menu and use its Add button.'));
      return;
    }
    addMessage(`${tr('فتحت لك تجهيز', 'Opened options for')} <b>${esc(item.name)}</b> (${count}).<br>${tr('اختر الإضافات المطلوبة ثم أضف الصنف إلى السلة.', 'Choose the add-ons you want, then add the item to your cart.')}`, 'bot', true);
  }

  window.v53BotSelectItem = function (id, quantity) {
    const item = menuItems().find(x => String(x.id) === String(id));
    addSelectedItem(item, quantity);
  };

  function renderMenuList() {
    const items = menuItems();
    if (!items.length) {
      addMessage(tr('لم تصل بيانات المنيو إلى هذا الجهاز بعد. اتصل بالإنترنت وافتح المنيو مرة واحدة لتحديثه.', 'The menu has not loaded on this device yet. Connect to the internet and open the menu to refresh it.'));
      return;
    }
    const available = items.filter(x => x.isUnavailable !== true);
    const html = available.map(item => {
      const price = Number(item.price) > 0 ? `${Number(item.price)} ${tr('ريال', 'YER')}` : tr('حسب الطلب', 'Price on request');
      return `<div class="flex items-center justify-between gap-2 border-b border-amber-500/15 py-1.5"><span>${esc(item.name)}</span><b class="text-amber-300 whitespace-nowrap">${esc(price)}</b></div>`;
    }).join('');
    addMessage(`<b>${tr('منيو المتميز الأصيل والأسعار المحفوظة في التطبيق:', 'Al-Mutamayiz Al-Aseel menu and prices stored in the app:')}</b><div class="max-h-[42vh] overflow-y-auto mt-2 pr-1">${html}</div>`, 'bot', true);
  }

  function trainingAnswer(query) {
    const rows = api()?.getTraining?.() || [];
    const q = normalize(query);
    const match = rows.find(row => row && row.is_active !== false && row.question && String(row.question).split(/[|/،,؛]/).some(part => part.trim().length > 1 && q.includes(normalize(part))))
      || rows.find(row => row && row.is_active !== false && Array.isArray(row.keywords) && row.keywords.some(k => q.includes(normalize(k))));
    return match?.answer ? String(match.answer) : '';
  }

  function answerRestaurantInfo(query) {
    const q = normalize(query);
    if (/(السلام عليكم|عليكم السلام|سلام عليكم)/.test(q)) {
      addMessage(tr('وعليكم السلام ورحمة الله وبركاته 🌟 حياك الله في المتميز الأصيل. كيف تطلب اليوم؟ تشتي تشوف المنيو أو نضيف لك صنف للسلة؟', 'Peace be upon you too! Welcome to Al-Mutamayiz Al-Aseel. What would you like to order today?'));
      return true;
    }
    if (/(صباح الخير|صباح النور)/.test(q)) {
      addMessage(tr('صباح النور والسرور 🌞 الله يجعل صباحك لذيذ. كيف نجهز لك صبوحك اليوم؟', 'Good morning! Hope your day starts deliciously. What can we prepare for breakfast?'));
      return true;
    }
    if (/(مساء الخير|مسا الخير|مساء النور)/.test(q)) {
      addMessage(tr('مساء النور والسرور 🌙 حياك الله. تشتي تشوف المنيو أو تختار وجبتك؟', 'Good evening! Welcome. Would you like to see the menu or choose a meal?'));
      return true;
    }
    if (/(السلام|مرحبا|هلا|اهلا|hello|hi|good morning|good evening)/.test(q)) {
      addMessage(tr('وعليكم السلام وحياك الله في المتميز الأصيل للفلافل 🌟 تشتي تشوف المنيو أو تطلب صنف؟', 'Welcome to Al-Mutamayiz Al-Aseel! Would you like to see the menu or order an item?'));
      return true;
    }
    if (/(دوام|فاتحين|مفتوح|متى تفتح|متى تقفل|ساعات العمل|working hours|open now)/.test(q)) {
      let time = '';
      let available = null;
      try { time = new Intl.DateTimeFormat('ar-YE', { timeZone: 'Asia/Aden', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date()); } catch (_) {}
      try { available = typeof window.v47IsServiceAvailable === 'function' ? window.v47IsServiceAvailable() : null; } catch (_) {}
      const statusText = available === true ? 'الخدمة متاحة الآن.' : available === false ? 'الخدمة غير متاحة الآن وفق الحالة أو الجدول المحدد.' : 'تحقق من حالة الإتاحة الظاهرة في صفحة الطلب.';
      addMessage(tr(`${statusText} الوقت الآن ${time || 'بتوقيت اليمن'}.`, `${available === true ? 'Service is available now.' : available === false ? 'Service is not available now according to the configured status.' : 'Check the availability shown in checkout.'} Current Yemen time: ${time || 'not available'}.`));
      return true;
    }
    if (/(الموقع الرسمي|موقعنا الالكتروني|الموقع الالكتروني|website|official site)/.test(q)) {
      addMessage(`<a class="text-amber-300 underline font-black" target="_blank" rel="noopener" href="https://sites.google.com/view/al-mo-tamayez-al-aseel-falafel">${tr('افتح الموقع الرسمي للمتميز الأصيل', 'Open the official Al-Aseel website')}</a>`, 'bot', true);
      return true;
    }
    if (/(عندكم اليوم|ايش عندكم|اش عندكم|وش عندكم|وش معكم|خاور معكم|خابر معكم|ايش الموجود|معكم فطور|صبوح)/.test(q)) {
      const items = menuItems().filter(x => x.isUnavailable !== true).slice(0, 8);
      if (!items.length) addMessage(tr('المنيو غير محمّل حالياً. افتح صفحة المنيو أو أعد المحاولة عند توفر الإنترنت.', 'The menu is not loaded yet. Open the menu page or try again when connected.'));
      else addMessage(`${tr('هذه تشكيلة من الأصناف الموجودة في المنيو الحالي:', 'Here is a selection from the current menu:')}<div class="mt-2">${items.map(x=>`<div class="flex justify-between gap-2 border-b border-amber-500/15 py-1.5"><b>${esc(x.name)}</b><span class="text-amber-300 whitespace-nowrap">${Number(x.price)>0?Number(x.price)+' '+tr('ريال','YER'):tr('حسب الطلب','Price on request')}</span></div>`).join('')}</div>${addActionButton(tr('فتح المنيو الكامل','Open full menu'),"window.switchTab?.('menu')")}`, 'bot', true);
      return true;
    }
    if (/(روابط|حسابات|صفحاتنا|فيسبوك|فيس|facebook|انستجرام|انستغرام|instagram|تيليجرام|تليجرام|telegram|تيك توك|tiktok|يوتيوب|youtube|twitter|تويتر|قناة)/.test(q)) {
      const links = [
        ['فيسبوك', 'https://www.facebook.com/share/19TQfy4hq5/'],
        ['إنستجرام', 'https://www.instagram.com/the_original_distinguished_fal'],
        ['تيليجرام', 'https://t.me/almotamayz1alaseel'],
        ['تيك توك', 'https://www.tiktok.com/@aseel734620405'],
        ['يوتيوب', 'https://youtube.com/channel/UCYgXGOzFrHwNLsIecrDa2cA'],
        ['تويتر X', 'https://x.com/yl70469754']
      ];
      addMessage(`${tr('هذه روابط صفحاتنا الرسمية:', 'Our official social pages:')}<br>${links.map(([name, href]) => `<a class="text-amber-300 underline font-black block py-1" target="_blank" rel="noopener" href="${href}">${name}</a>`).join('')}`, 'bot', true);
      return true;
    }
    if (/(موقع|وينكم|فينكم|عنوان|خريطه|location|address|map)/.test(q)) {
      addMessage(`${tr('موقعنا: صنعاء — شارع مجاهد — مقابل محلات ياسين الزريقي.', 'Location: Mujahid Street, Sana’a, opposite Yassin Al-Zuraiki shops.')}<br><a class="text-amber-300 underline font-black" target="_blank" rel="noopener" href="https://share.google/6BHHnd3a4PZPzXpq7">${tr('افتح موقع المتميز الأصيل على الخريطة', 'Open Al-Mutamayiz Al-Aseel location map')}</a>`, 'bot', true);
      return true;
    }
    if (/(واتساب|تواصل|رقم|هاتف|اتصل|whatsapp|contact|phone|call)/.test(q)) {
      addMessage(`${tr('رقم الواتساب:', 'WhatsApp:')} <b>734620405</b><br>${tr('رقم الهاتف:', 'Phone:')} <b>779592211</b><br><a class="text-amber-300 underline font-black" target="_blank" rel="noopener" href="https://wa.me/967734620405">${tr('افتح محادثة واتساب', 'Open WhatsApp chat')}</a>`, 'bot', true);
      return true;
    }
    if (/(توصيل|دليفري|رسوم التوصيل|delivery|shipping)/.test(q)) {
      addMessage(tr('التوصيل مجاني في شارع مجاهد والأماكن القريبة المجاورة لمقر العمل والفروع. أما المناطق الأخرى فتحدد رسوم التوصيل حسب المسافة والمنطقة، ويتم الاتفاق عليها قبل تأكيد التوصيل.', 'Delivery is free on Mujahid Street and nearby areas near the branch and nearby locations. Other areas have a fee based on distance and location, agreed before delivery is confirmed.'));
      return true;
    }
    if (/(نقاط|رصيد|مكافاه|ولاء|points|loyalty|reward)/.test(q)) {
      addMessage(tr('نظام النقاط: كل 10 ريالات من المشتريات المؤهلة = نقطة واحدة، وكل 100 نقطة = مكافأة بقيمة 100 ريال. لا تُضاف النقاط إلا بعد اكتمال الشراء والتوصيل وتأكيد الإدارة.', 'Loyalty: every 10 YER in eligible purchases earns 1 point; 100 points can be redeemed for a 100 YER reward. Points are added only after purchase, delivery, and owner confirmation.'));
      return true;
    }
    if (/(محافظ|الدفع|ادفع|فلوس|كاش|payment|wallet)/.test(q)) {
      addMessage(tr('الدفع النقدي عند الاستلام متاح. أما المحافظ وأرقام التحويل المعتمدة فتظهر في صفحة السلة/الدفع؛ اعتمد الأرقام المعروضة هناك فقط حتى لا تستخدم رقماً قديماً.', 'Cash on delivery is available. Approved wallets and transfer numbers are shown at checkout; use only the details currently displayed there.'));
      return true;
    }
    if (/(فرع|فروع|branch)/.test(q)) {
      const branches = api()?.getContext?.()?.branches || [];
      if (branches.length) addMessage(branches.map(b => `${esc(b.name || 'فرع')} — ${esc(b.city || 'صنعاء')}`).join('<br>'), 'bot', true);
      else addMessage(tr('لم تصل بيانات الفروع إلى هذا الجهاز حالياً. افتح المنيو أو حدّث التطبيق عند توفر الإنترنت.', 'Branch information is not loaded on this device yet. Refresh the app while online.'));
      return true;
    }
    return false;
  }

  function handleInput(raw) {
    const q = normalize(raw);
    if (!q) return;
    if (/^(الغاء|لا|لا شكرا|cancel|no|no thanks)$/.test(q) && window.__v53BotPendingChoice) {
      window.__v53BotPendingChoice = null;
      addMessage(tr('تم إلغاء الاختيار، ولم أضف شيئاً إلى السلة.', 'Selection cancelled. Nothing was added to your cart.'));
      return;
    }
    if (/^(المنيو|المنيو كامل|القائمه|قائمه الطعام|menu|full menu|all menu|كل الاسعار|الاسعار كامله|اسعار كل الاصناف|كم اسعاركم)$/i.test(q)) {
      window.__v53BotPendingChoice = null;
      renderMenuList();
      return;
    }
    if (handleOrderQuestion(raw)) return;

    const trained = trainingAnswer(raw);
    if (trained) { addMessage(trained); return; }
    if (answerRestaurantInfo(raw)) return;

    const candidates = findCandidates(raw);
    const priceQuestion = isPriceQuestion(raw);
    if (candidates.length && priceQuestion) {
      const html = candidates.map(item => `<div class="border-b border-amber-500/15 py-1.5"><b>${esc(item.name)}</b>: <span class="text-amber-300">${Number(item.price) > 0 ? `${Number(item.price)} ${tr('ريال', 'YER')}` : tr('حسب الطلب', 'Price on request')}</span>${item.isUnavailable === true ? ` · ${tr('غير متوفر', 'Unavailable')}` : ''}</div>`).join('');
      addMessage(`<b>${tr('الأسعار بحسب المنيو الحالي:', 'Prices from the current menu:')}</b><div class="max-h-48 overflow-y-auto mt-2">${html}</div>`, 'bot', true);
      return;
    }
    if (candidates.length) {
      const intent = isOrderIntent(raw);
      const qty = parseQuantity(raw, candidates.length === 1 ? candidates[0] : null);
      if (candidates.length === 1 && intent) {
        addSelectedItem(candidates[0], qty);
        return;
      }
      window.__v53BotPendingChoice = { quantity: qty, intent: intent ? 'add' : 'choose' };
      renderItemChoices(candidates, qty, intent);
      return;
    }

    if (/(السله|سله|cart)/.test(q)) {
      const rows = api()?.getCart?.() || [];
      const total = rows.reduce((sum, row) => sum + Number(api()?.lineUnit?.(row) ?? row.price ?? 0) * (Number(row.quantity) || 1), 0);
      const summary = rows.length ? rows.map(row => `<div class="border-b border-amber-500/15 py-1.5">${esc(row.name)} × ${Number(row.quantity) || 1}</div>`).join('') : tr('السلة فارغة حالياً.', 'Your cart is currently empty.');
      const cartAction = "window.switchTab?.(" + String.fromCharCode(39) + "cart" + String.fromCharCode(39) + ")";
      addMessage(`${summary}<div class="mt-2 font-black text-amber-300">${tr('المجموع المبدئي:', 'Estimated subtotal:')} ${total} ${tr('ريال', 'YER')}</div>${addActionButton(tr('افتح السلة', 'Open cart'), cartAction, 'green')}`, 'bot', true);
      return;
    }
    if (/(المنيو|الاصناف|الصنف|القائمه|menu)/.test(q)) { renderMenuList(); return; }
    if (/(اسف|شكرا|مشكور|تسلم|يعطيك العافيه|thank)/.test(q)) { addMessage(tr('العفو، شرفتنا في المتميز الأصيل 💛', 'You are welcome. Thank you for choosing Al-Aseel!')); return; }
    const words=q.split(' ').filter(w=>w.length>2&&!YEMENI_ALL.some(d=>normalize(d)===w));
    const near=menuItems().filter(item=>words.some(w=>normalize(`${item.name||''} ${item.description||''}`).includes(w))).slice(0,3);
    if(near.length){
      const html=near.map(item=>`<div class="flex items-center justify-between gap-2 py-1 border-b border-amber-500/20"><span>${esc(item.name)}</span><button type="button" class="bg-amber-400 text-black rounded-lg px-2 py-1 font-black" onclick="window.v53BotSelectItem('${esc(item.id)}',1)">${tr('اختيار','Choose')}</button></div>`).join('');
      addMessage(`${tr('لم أفهم الاسم تماماً. هل تقصد أحد هذه الأصناف؟','I did not quite understand. Did you mean one of these items?')}<div class="mt-2">${html}</div>${tr('وإذا لم يكن قصدك، اكتب اسم الصنف كما يظهر في المنيو.','If not, type the item name as shown in the menu.')}`, 'bot', true);return;
    }
    addMessage(tr('عذراً، ما فهمت قصدك تماماً 💛 هل تسأل عن صنف، سعر، توصيل، أو طلبك؟ اكتب كلمة من سؤالك أو قل «المنيو كامل»، وأنا أساعدك.', 'Sorry, I did not quite catch that. Are you asking about an item, its price, delivery, or your order? Try another word or ask for the full menu.'));
  }

  function sendBot() {
    const input = $('bot-input');
    if (!input) return;
    const raw = String(input.value || '').trim();
    if (!raw) return;
    addMessage((isEnglish() ? 'You: ' : 'أنت: ') + raw, 'user', false);
    input.value = '';
    try { handleInput(raw); }
    catch (error) {
      console.error('Al-Aseel service assistant error:', error);
      addMessage(tr('حدث خطأ أثناء معالجة الرسالة. لم أغيّر السلة. جرّب كتابة اسم الصنف أو فتح المنيو.', 'There was an error processing your message. Your cart was not changed. Try an item name or open the menu.'));
    }
    scrollChatToBottom();
  }

  window.sendBot = sendBot;
  window.quickBot = function (text) { const input = $('bot-input'); if (!input) return; input.value = String(text || ''); sendBot(); };

  function installChatScrolling() {
    const chat = $('tab-chat');
    const box = messages();
    if (!chat || !box) return;
    chat.classList.add('v53-bot-ready');
    box.setAttribute('role', 'log');
    box.setAttribute('aria-live', 'polite');
    box.setAttribute('aria-relevant', 'additions text');
    box.style.overflowY = 'auto';
    box.style.overscrollBehavior = 'contain';
    box.style.webkitOverflowScrolling = 'touch';
    if (window.MutationObserver && !box.dataset.v53ScrollObserver) {
      box.dataset.v53ScrollObserver = '1';
      new MutationObserver(scrollChatToBottom).observe(box, { childList: true, subtree: true });
    }
    scrollChatToBottom();
  }

  function clearConversationOnExit() {
    const box = messages();
    if (box) box.innerHTML = '';
    const input = $('bot-input');
    if (input) input.value = '';
    window.__v53BotPendingChoice = null;
  }
  // Conversation is intentionally never written to localStorage or cloud storage.
  window.addEventListener('pagehide', clearConversationOnExit);
  window.addEventListener('beforeunload', clearConversationOnExit);
  window.addEventListener('pageshow', () => {
    const box = messages();
    if (box && !box.children.length) addMessage(tr('هلا والله نورت المتميز الأصيل للفلافل 🌟 اكتب اسم الصنف أو اسأل عن السعر أو التوصيل.', 'Welcome back to Al-Mutamayiz Al-Aseel! Ask about a menu item, price, or delivery.'));
  });

  const style = document.createElement('style');
  style.id = 'APP_PHASE2_BOT_CHAT_LAYOUT';
  style.textContent = `
    #tab-chat.extra20-chat-open { display:flex!important; flex-direction:column!important; min-height:0!important; height:100dvh!important; max-height:100dvh!important; overflow:hidden!important; }
    #tab-chat.extra20-chat-open #bot-msgs { flex:1 1 0!important; min-height:0!important; height:0!important; max-height:none!important; overflow-y:auto!important; overflow-x:hidden!important; overscroll-behavior:contain!important; -webkit-overflow-scrolling:touch!important; touch-action:pan-y!important; scroll-behavior:auto!important; padding-bottom:18px!important; }
    #tab-chat.extra20-chat-open > .bg-gradient-to-r,
    #tab-chat.extra20-chat-open > .px-3.py-2,
    #tab-chat.extra20-chat-open > .p-3.border-t { flex:0 0 auto!important; }
    #tab-chat.extra20-chat-open #bot-input { min-width:0!important; }
    #bot-msgs .v53-chat-reply, #bot-msgs .v53-chat-user { max-width:100%; overflow-wrap:anywhere; }
    #bot-msgs button:disabled { opacity:.55; cursor:not-allowed; }
  `;
  document.head.appendChild(style);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installChatScrolling, { once: true });
  else installChatScrolling();
  window.addEventListener('load', installChatScrolling, { once: true });
  window.addEventListener('resize', scrollChatToBottom, { passive: true });
  const _switchTab = window.switchTab;
  if (typeof _switchTab === 'function' && !_switchTab.__v53ChatScroll) {
    const wrapped = function (tab) {
      const result = _switchTab.apply(this, arguments);
      if (tab === 'chat') setTimeout(() => { installChatScrolling(); scrollChatToBottom(); $('bot-input')?.focus?.({ preventScroll: true }); }, 40);
      return result;
    };
    wrapped.__v53ChatScroll = true;
    window.switchTab = wrapped;
    try { switchTab = wrapped; } catch (_) {}
  }
  window.__ASEEL_PHASE2_BOT__ = { version: '53.28', localFirst: true, clearsOnExit: true, addsToCart: true };
})();
