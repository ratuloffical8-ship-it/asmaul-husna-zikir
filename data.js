/* ==========================================================
   জিকির অ্যাপ — ডাটা ফাইল (নতুন সিস্টেম)
   ১৪টি নাম, প্রতিটির টার্গেট = তার আবজাদ (কবীর) সংখ্যা
   সবগুলোর "সাগির" (অঙ্কমূল) = ২
   প্রতিদিন এই ১৪টি নামই সম্পূর্ণ পড়তে হবে, মোট ১১ দিন ধারাবাহিকভাবে
   ========================================================== */

const DHIKR_NAMES = [
  { order: 11, label: "আল-খালিক",              arabic: "الخالق",              meaning: "সৃষ্টিকর্তা",                         abjad: 731,  sagir: 2 },
  { order: 17, label: "আর-রাজ্জাক",             arabic: "الرزاق",              meaning: "রিযিকদাতা",                          abjad: 308,  sagir: 2 },
  { order: 31, label: "আল-খবীর",               arabic: "الخبير",              meaning: "সর্বজ্ঞ, সম্যক অবহিত",                abjad: 812,  sagir: 2 },
  { order: 36, label: "আল-আলী",                arabic: "العلي",               meaning: "সর্বোচ্চ",                           abjad: 110,  sagir: 2 },
  { order: 45, label: "আল-ওয়াসি'",             arabic: "الواسع",              meaning: "প্রশস্তদাতা, সর্বব্যাপী",             abjad: 137,  sagir: 2 },
  { order: 47, label: "আল-ওয়াদুদ",             arabic: "الودود",              meaning: "পরম স্নেহময়, প্রেমময়",                abjad: 20,   sagir: 2 },
  { order: 58, label: "আল-মুবদী'",              arabic: "المبدئ",              meaning: "উদ্ভাবনকারী, প্রথম সৃষ্টিকারী",         abjad: 56,   sagir: 2 },
  { order: 77, label: "আল-ওয়ালি",              arabic: "الولي",               meaning: "অভিভাবক, বন্ধু",                      abjad: 47,   sagir: 2 },
  { order: 78, label: "আল-মুতাআলি",             arabic: "المتعالي",            meaning: "সর্বোচ্চ মহিমান্বিত",                  abjad: 551,  sagir: 2 },
  { order: 85, label: "যুল-জালালি ওয়াল-ইকরাম",  arabic: "ذو الجلال والإكرام",  meaning: "মহিমা ও দানশীলতার অধিকারী",           abjad: 1100, sagir: 2 },
  { order: 86, label: "আল-মুকসিত",              arabic: "المقسط",              meaning: "ন্যায়বিচারক",                        abjad: 209,  sagir: 2 },
  { order: 89, label: "আল-মুগনি",               arabic: "المغني",              meaning: "অভাবমোচনকারী, ঐশ্বর্যদাতা",           abjad: 1100, sagir: 2 },
  { order: 91, label: "আদ-দার্র",               arabic: "الضار",               meaning: "ক্ষতিসাধনকারী (তাঁর হিকমতে)",          abjad: 1001, sagir: 2 },
  { order: 94, label: "আল-হাদী",                arabic: "الهادي",              meaning: "পথপ্রদর্শক",                          abjad: 20,   sagir: 2 }
];

/* মোট ১১ দিন — প্রতিদিন উপরের ১৪টা নামই আবার নতুন করে (আবজাদ সংখ্যা অনুযায়ী) পড়তে হবে */
const ELEVEN_DAY_CONFIG = {
  totalDays: 11,
  title: "১১ দিনের জিকির"
};

/* সহায়ক: একটা নির্দিষ্ট দিনের জন্য ইউনিট লিস্ট তৈরি (প্রতিটা নাম = একটা ইউনিট) */
function buildDailyUnits() {
  return DHIKR_NAMES.map((n, idx) => ({
    id: "dn-" + n.order,
    kind: "name",
    label: n.label,
    arabic: n.arabic,
    meaning: n.meaning,
    target: n.abjad,
    sagir: n.sagir,
    order: n.order,
    indexInDay: idx + 1,
    totalInDay: DHIKR_NAMES.length
  }));
}

/* ==========================================================
   দ্বিতীয় ট্যাব — "সূরা ও অন্যান্য" — শুরুতে খালি,
   সেটিংস থেকে ইউজার নিজে যোগ করবে (নাম বা আয়াত, নিজস্ব টার্গেট সংখ্যা)
   ========================================================== */
const EXTRA_TAB_DEFAULT = {
  title: "সূরা ও অন্যান্য",
  items: [] // { id, kind:'name'|'ayat', label, arabic, meaning, reference, target }
};
