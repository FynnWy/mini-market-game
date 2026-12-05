/**
 * Walk-on purchase pads (Phase 2B). Rows are [English, Sorani, Arabic], merged into both RTL
 * dictionaries like the office copy. Sorani and Arabic drafts await a native-speaker review.
 */
export const purchasePadCopy: Array<[string, string, string]> = [
  ['Tomato plant', 'ڕووەکی تەماتە', 'نبتة طماطم'],
  ['Chicken nest', 'هێلانەی مریشک', 'عش دجاج'],
  ['Harvest helper', 'یاریدەدەری کۆکردنەوە', 'مساعد حصاد'],
  ['Step on to buy', 'بوەستە بۆ کڕین', 'قف للشراء'],
  ['Buying', 'دەکڕدرێت', 'جارٍ الشراء'],
  ['Locked', 'داخراوە', 'مقفل'],
  [
    'Stand on the price pad in the tomato patch, or buy any upgrade in Manage.',
    'لەسەر خانەی کڕین لە کێڵگەی تەماتە بوەستە، یان هەر نوێکردنەوەیەک لە بەڕێوەبردن بکڕە.',
    'قف على منصة الشراء في حقل الطماطم، أو اشترِ أي ترقية من الإدارة.',
  ],
  [
    'Let checkout run while you harvest. Hire on the cashier pad beside checkout, or in Manage → Staff.',
    'کاتێک بەرهەم کۆدەکەیتەوە، با کاشێر کار بکات. لەسەر خانەی کڕینی کاشێر لە تەنیشت سندوقی پارەدان، یان لە بەڕێوەبردن ← کارمەندەکان دایبمەزرێنە.',
    'اترك الصندوق يعمل أثناء الحصاد. وظّف أمين الصندوق من منصة الشراء بجانب الصندوق، أو من الإدارة ← الطاقم.',
  ],
  [
    'Eggs sell for $7. Open the coop on its gate pad, or in Manage → Farms.',
    'هێلکە بە $٧ دەفرۆشرێت. ماڵی مریشک لەسەر خانەی کڕینی دەروازەکەی، یان لە بەڕێوەبردن ← کێڵگەکان بکەرەوە.',
    'يُباع البيض بسعر $٧. افتح حظيرة الدجاج من منصة الشراء عند بوابتها، أو من الإدارة ← المزارع.',
  ],
  [
    'Hire a harvest helper on the pad outside the entrance, or in Manage → Staff.',
    'یاریدەدەرێکی کۆکردنەوە لەسەر خانەی کڕین لە دەرەوەی دەروازە، یان لە بەڕێوەبردن ← کارمەندەکان دابمەزرێنە.',
    'وظّف مساعد حصاد من منصة الشراء خارج المدخل، أو من الإدارة ← الطاقم.',
  ],
];

export const purchasePadPatterns: Array<[string, string, string]> = [
  [
    '{0}/20 orders · reach player level 3, then open the department on its pad or in Manage → Store.',
    '{0}/٢٠ داواکاری · بگە بە ئاستی ٣، پاشان بەشەکە لەسەر خانەی کڕینەکەی یان لە بەڕێوەبردن ← مارکێت بکەرەوە.',
    'الطلبات: {0}/٢٠ · صِل إلى المستوى ٣ ثم افتح القسم من منصة الشراء أو من الإدارة ← المتجر.',
  ],
];
