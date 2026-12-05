export const SUPPORTED_LOCALES = [
  { code: "pt", label: "Português" },
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "zh-Hans", label: "中文" },
  { code: "hi", label: "हिन्दी" },
  { code: "ar", label: "العربية" },
  { code: "fr", label: "Français" },
  { code: "bn", label: "বাংলা" },
  { code: "id", label: "Bahasa Indonesia" },
  { code: "ur", label: "اردو" }
];

const messages = {
  pt: {discover:"Descobrir",categories:"Categorias",create:"Criar",saved:"Guardados",profile:"Perfil",search:"Pesquisar projetos, criadores e categorias...",dataSaver:"Poupança de dados",theme:"Alternar tema",heroPill:"UM UNIVERSO DE CRIATIVIDADE",heroTitleA:"Descobre.",heroTitleB:"Cria.",heroTitleC:"Partilha.",heroText:"Um lugar para encontrar projetos, conhecer criadores e dar visibilidade às tuas ideias.",explore:"Explorar projetos",all:"Todos",recent:"Descobertas recentes",recentSub:"Projetos reais publicados pela comunidade",creators:"Criadores para seguir",follow:"Seguir",following:"A seguir",popular:"Populares",likes:"gostos",favorites:"favoritos",open:"Abrir projeto"},
  en: {discover:"Discover",categories:"Categories",create:"Create",saved:"Saved",profile:"Profile",search:"Search projects, creators and categories...",dataSaver:"Data saver",theme:"Toggle theme",heroPill:"A UNIVERSE OF CREATIVITY",heroTitleA:"Discover.",heroTitleB:"Create.",heroTitleC:"Share.",heroText:"A place to find projects, meet creators and give your ideas visibility.",explore:"Explore projects",all:"All",recent:"Recent discoveries",recentSub:"Real projects published by the community",creators:"Creators to follow",follow:"Follow",following:"Following",popular:"Popular",likes:"likes",favorites:"favorites",open:"Open project"},
  es: {discover:"Descubrir",categories:"Categorías",create:"Crear",saved:"Guardados",profile:"Perfil",search:"Buscar proyectos, creadores y categorías...",dataSaver:"Ahorro de datos",theme:"Cambiar tema",heroPill:"UN UNIVERSO DE CREATIVIDAD",heroTitleA:"Descubre.",heroTitleB:"Crea.",heroTitleC:"Comparte.",heroText:"Un lugar para encontrar proyectos, conocer creadores y dar visibilidad a tus ideas.",explore:"Explorar proyectos",all:"Todos",recent:"Descubrimientos recientes",recentSub:"Proyectos reales publicados por la comunidad",creators:"Creadores para seguir",follow:"Seguir",following:"Siguiendo",popular:"Populares",likes:"me gusta",favorites:"favoritos",open:"Abrir proyecto"},
  "zh-Hans": {discover:"发现",categories:"分类",create:"创建",saved:"收藏",profile:"个人资料",search:"搜索项目、创作者和类别…",dataSaver:"节省流量",theme:"切换主题",heroPill:"创意的宇宙",heroTitleA:"发现。",heroTitleB:"创造。",heroTitleC:"分享。",heroText:"发现项目、认识创作者，让你的创意获得关注。",explore:"探索项目",all:"全部",recent:"最新发现",recentSub:"社区发布的真实项目",creators:"值得关注的创作者",follow:"关注",following:"已关注",popular:"热门",likes:"赞",favorites:"收藏",open:"打开项目"},
  hi: {discover:"खोजें",categories:"श्रेणियाँ",create:"बनाएँ",saved:"सहेजे गए",profile:"प्रोफ़ाइल",search:"प्रोजेक्ट, क्रिएटर और श्रेणियाँ खोजें…",dataSaver:"डेटा बचत",theme:"थीम बदलें",heroPill:"रचनात्मकता का संसार",heroTitleA:"खोजें।",heroTitleB:"बनाएँ।",heroTitleC:"साझा करें।",heroText:"प्रोजेक्ट खोजें, क्रिएटर्स से मिलें और अपने विचारों को पहचान दिलाएँ।",explore:"प्रोजेक्ट देखें",all:"सभी",recent:"नई खोजें",recentSub:"समुदाय द्वारा प्रकाशित वास्तविक प्रोजेक्ट",creators:"फ़ॉलो करने योग्य क्रिएटर",follow:"फ़ॉलो करें",following:"फ़ॉलो कर रहे हैं",popular:"लोकप्रिय",likes:"लाइक",favorites:"पसंदीदा",open:"प्रोजेक्ट खोलें"},
  ar: {discover:"اكتشف",categories:"الفئات",create:"أنشئ",saved:"المحفوظات",profile:"الملف الشخصي",search:"ابحث عن المشاريع والمبدعين والفئات…",dataSaver:"توفير البيانات",theme:"تغيير المظهر",heroPill:"عالم من الإبداع",heroTitleA:"اكتشف.",heroTitleB:"أنشئ.",heroTitleC:"شارك.",heroText:"مكان للعثور على المشاريع والتعرّف على المبدعين وإبراز أفكارك.",explore:"استكشف المشاريع",all:"الكل",recent:"اكتشافات حديثة",recentSub:"مشاريع حقيقية نشرها المجتمع",creators:"مبدعون لمتابعتهم",follow:"متابعة",following:"تتابعه",popular:"الأكثر شعبية",likes:"إعجابات",favorites:"مفضلة",open:"افتح المشروع"},
  fr: {discover:"Découvrir",categories:"Catégories",create:"Créer",saved:"Enregistrés",profile:"Profil",search:"Rechercher des projets, créateurs et catégories…",dataSaver:"Économie de données",theme:"Changer le thème",heroPill:"UN UNIVERS DE CRÉATIVITÉ",heroTitleA:"Découvrez.",heroTitleB:"Créez.",heroTitleC:"Partagez.",heroText:"Un lieu pour trouver des projets, rencontrer des créateurs et faire connaître vos idées.",explore:"Explorer les projets",all:"Tous",recent:"Découvertes récentes",recentSub:"Projets réels publiés par la communauté",creators:"Créateurs à suivre",follow:"Suivre",following:"Abonné",popular:"Populaires",likes:"j’aime",favorites:"favoris",open:"Ouvrir le projet"},
  bn: {discover:"আবিষ্কার",categories:"বিভাগ",create:"তৈরি করুন",saved:"সংরক্ষিত",profile:"প্রোফাইল",search:"প্রকল্প, নির্মাতা ও বিভাগ খুঁজুন…",dataSaver:"ডেটা সাশ্রয়",theme:"থিম পরিবর্তন",heroPill:"সৃজনশীলতার এক জগৎ",heroTitleA:"আবিষ্কার করুন।",heroTitleB:"তৈরি করুন।",heroTitleC:"শেয়ার করুন।",heroText:"প্রকল্প খুঁজুন, নির্মাতাদের সঙ্গে পরিচিত হন এবং আপনার ধারণাকে পরিচিত করুন।",explore:"প্রকল্প দেখুন",all:"সব",recent:"সাম্প্রতিক আবিষ্কার",recentSub:"কমিউনিটির প্রকাশিত বাস্তব প্রকল্প",creators:"অনুসরণ করার মতো নির্মাতা",follow:"অনুসরণ",following:"অনুসরণ করছেন",popular:"জনপ্রিয়",likes:"লাইক",favorites:"পছন্দের",open:"প্রকল্প খুলুন"},
  id: {discover:"Temukan",categories:"Kategori",create:"Buat",saved:"Tersimpan",profile:"Profil",search:"Cari proyek, kreator, dan kategori…",dataSaver:"Hemat data",theme:"Ganti tema",heroPill:"SEMESTA KREATIVITAS",heroTitleA:"Temukan.",heroTitleB:"Ciptakan.",heroTitleC:"Bagikan.",heroText:"Tempat menemukan proyek, mengenal kreator, dan memperkenalkan ide-ide Anda.",explore:"Jelajahi proyek",all:"Semua",recent:"Temuan terbaru",recentSub:"Proyek nyata yang diterbitkan komunitas",creators:"Kreator untuk diikuti",follow:"Ikuti",following:"Mengikuti",popular:"Populer",likes:"suka",favorites:"favorit",open:"Buka proyek"},
  ur: {discover:"دریافت کریں",categories:"اقسام",create:"بنائیں",saved:"محفوظ",profile:"پروفائل",search:"پروجیکٹس، تخلیق کار اور اقسام تلاش کریں…",dataSaver:"ڈیٹا کی بچت",theme:"تھیم تبدیل کریں",heroPill:"تخلیقی صلاحیتوں کی دنیا",heroTitleA:"دریافت کریں۔",heroTitleB:"بنائیں۔",heroTitleC:"شیئر کریں۔",heroText:"پروجیکٹس تلاش کریں، تخلیق کاروں سے ملیں اور اپنے خیالات کو نمایاں کریں۔",explore:"پروجیکٹس دیکھیں",all:"سب",recent:"تازہ دریافتیں",recentSub:"کمیونٹی کے شائع کردہ حقیقی پروجیکٹس",creators:"فالو کرنے کے لیے تخلیق کار",follow:"فالو کریں",following:"فالو کر رہے ہیں",popular:"مقبول",likes:"پسند",favorites:"پسندیدہ",open:"پروجیکٹ کھولیں"}
};


const discoveryMessages = {
  pt: {featured:"Em destaque",featuredSub:"Projetos selecionados para conheceres melhor.",communitySub:"Explora aplicações, ferramentas, jogos, websites e outras criações.",moreInArea:"Mais criações nesta área.",by:"por"},
  en: {featured:"Featured",featuredSub:"Selected projects worth exploring.",communitySub:"Explore apps, tools, games, websites and other creations.",moreInArea:"More creations in this category.",by:"by"},
  es: {featured:"Destacados",featuredSub:"Proyectos seleccionados para descubrir.",communitySub:"Explora aplicaciones, herramientas, juegos, sitios web y otras creaciones.",moreInArea:"Más creaciones en esta categoría.",by:"por"},
  "zh-Hans": {featured:"精选",featuredSub:"值得探索的精选项目。",communitySub:"探索应用、工具、游戏、网站和更多创作。",moreInArea:"此类别中的更多创作。",by:"作者"},
  hi: {featured:"विशेष",featuredSub:"खोजने के लिए चुने गए प्रोजेक्ट।",communitySub:"ऐप्स, टूल, गेम, वेबसाइट और अन्य रचनाएँ देखें।",moreInArea:"इस श्रेणी में और रचनाएँ।",by:"द्वारा"},
  ar: {featured:"مختارة",featuredSub:"مشاريع مختارة تستحق الاستكشاف.",communitySub:"استكشف التطبيقات والأدوات والألعاب والمواقع والمزيد.",moreInArea:"المزيد من الإبداعات في هذه الفئة.",by:"بواسطة"},
  fr: {featured:"À la une",featuredSub:"Des projets sélectionnés à découvrir.",communitySub:"Explorez des applications, outils, jeux, sites web et autres créations.",moreInArea:"Plus de créations dans cette catégorie.",by:"par"},
  bn: {featured:"নির্বাচিত",featuredSub:"আবিষ্কারের জন্য বাছাই করা প্রকল্প।",communitySub:"অ্যাপ, টুল, গেম, ওয়েবসাইট এবং আরও সৃষ্টি দেখুন।",moreInArea:"এই বিভাগে আরও সৃষ্টি।",by:"নির্মাতা"},
  id: {featured:"Pilihan",featuredSub:"Proyek pilihan yang layak dijelajahi.",communitySub:"Jelajahi aplikasi, alat, game, situs web, dan kreasi lainnya.",moreInArea:"Kreasi lainnya dalam kategori ini.",by:"oleh"},
  ur: {featured:"نمایاں",featuredSub:"دریافت کے لیے منتخب منصوبے۔",communitySub:"ایپس، ٹولز، گیمز، ویب سائٹس اور دیگر تخلیقات دریافت کریں۔",moreInArea:"اس زمرے میں مزید تخلیقات۔",by:"کی جانب سے"}
};
for (const [locale, values] of Object.entries(discoveryMessages)) {
  Object.assign(messages[locale], values);
}


const heroLineTranslations = {
  pt:"Tudo num só lugar.",en:"Everything in one place.",es:"Todo en un solo lugar.",
  "zh-Hans":"尽在一处。",hi:"सब कुछ एक ही जगह।",ar:"كل شيء في مكان واحد.",
  fr:"Tout au même endroit.",bn:"সবকিছু এক জায়গায়।",id:"Semua dalam satu tempat.",ur:"سب کچھ ایک ہی جگہ۔"
};
for(const [locale,value] of Object.entries(heroLineTranslations))messages[locale].heroTitleD=value;

let activeLocale = "pt";
export function getLocale() { return activeLocale; }
export function setLocale(locale) {
  const selected = SUPPORTED_LOCALES.some(item => item.code === locale) ? locale : "pt";
  activeLocale = selected;
  try { localStorage.setItem("nd-language", selected); } catch (_) {}
  document.documentElement.lang = selected;
  document.documentElement.dir = ["ar","ur"].includes(selected) ? "rtl" : "ltr";
  document.documentElement.dataset.locale = selected;
  return selected;
}
export function t(key) {
  return messages[activeLocale]?.[key] ?? messages.pt[key] ?? key;
}
export function initLocale() {
  let saved = "";
  try { saved = localStorage.getItem("nd-language") || ""; } catch (_) {}
  if (!saved) {
    const browser = (navigator.language || "pt").toLowerCase();
    saved = browser.startsWith("pt") ? "pt" : browser.startsWith("es") ? "es" :
      browser.startsWith("fr") ? "fr" : browser.startsWith("ar") ? "ar" :
      browser.startsWith("hi") ? "hi" : browser.startsWith("bn") ? "bn" :
      browser.startsWith("id") ? "id" : browser.startsWith("ur") ? "ur" :
      browser.startsWith("zh") ? "zh-Hans" : "en";
  }
  setLocale(saved);
}
