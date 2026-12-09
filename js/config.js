/* إعدادات صاحب التطبيق
 * عدّاد الزوار (اختياري ومجاني) عبر GoatCounter — لا يجمع أي إنجازات أو بيانات شخصية،
 * بل يعدّ مرات فتح التطبيق فقط.
 * 1) أنشئ حسابًا مجانيًا على https://www.goatcounter.com واختر رمزًا (code) مثل: ghiras-rajab
 * 2) من Settings في GoatCounter فعّل: «Allow adding visitor counts on your website»
 * 3) ضع الرمز هنا ثم ارفع الملف إلى GitHub.
 */
window.GHIRAS_CONFIG = {
  // بداية رجب وفق الإعلان الرسمي — تظهر لجميع المستخدمين ما لم يغيّرها أحدهم من إعداداته
  rajabStart: "2026-12-11",   // الجمعة 11 كانون الأول 2026 = 1 رجب 1448
  rajabLength: null,          // 29 أو 30 بعد الإعلان عن رؤية هلال شعبان (اتركه null للتقدير)
  ramadanStart: "",           // مثال: "2027-02-09" بعد الإعلان الرسمي (اتركه فارغًا للتقدير)
  ramadanLength: null,        // 29 أو 30 (اتركه null = 30)

  goatcounterCode: "",        // مثال: "ghiras-rajab"
  showVisitorCount: true      // إظهار عدد الزوار في صفحة الإعدادات
};
