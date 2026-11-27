# متطلبات تحويل V46 إلى APK بإشعارات FCM أصلية

هذه الحزمة لا تحتوي مشروع Android Studio أو ملفات Gradle، لذلك لا يمكن إنتاج APK أصلي منها وحدها.

لإنشاء APK لاحقاً:

1. استخدم مشروع التغليف Android/Capacitor/WebView الذي سيحتوي صفحة التطبيق.
2. اجعل رابط التطبيق يعمل عبر HTTPS في WebView، أو استعمل ملفات الويب داخل غلاف موثوق مع إعدادات أصلية صحيحة.
3. أضف Firebase Android SDK وFirebase Messaging إلى مشروع Android.
4. أضف `google-services.json` الخاص بتطبيق Android المسجل داخل Firebase، وليس `firebase-config.js` المخصص للويب.
5. فعّل Android notification channels، واطلب إذن `POST_NOTIFICATIONS` على Android 13+، وتعامل مع استقبال الإشعار والنقر لفتح صفحة العروض.
6. احتفظ بمفتاح Firebase Service Account في Supabase Edge Function فقط. لا تضعه في APK.
7. اختبر وصول الإشعارات والتعامل مع الضغط عليها في foreground/background/terminated على أجهزة Android مختلفة قبل النشر.

مهم: `appId` الخاص بويب Firebase لا يحدد وحده Android package name. يجب إدخال اسم حزمة Android الفعلي عند تسجيل تطبيق Android في Firebase. لم يتم إنشاء APK أو توقيعه في هذه الحزمة.
