import type { Intent } from "../adapters/picks-logic";

export type Line = Extract<Intent, "stoaci" | "rasyonalist" | "varolus">;

/** Üç gündelik ikilem; her seçenek bir düşünce çizgisine yazılır. */
export const DILEMMAS: readonly { question: string; answers: readonly { text: string; line: Line }[] }[] = [
  {
    question: "Aylarca hazırlandığınız iş son anda iptal oldu. O akşam ne yaparsınız?",
    answers: [
      { text: "Elimde olanla olmayanı ayırır, yarına bakarım.", line: "stoaci" },
      { text: "Nerede yanlış hesap yaptığımı adım adım çıkarırım.", line: "rasyonalist" },
      { text: "Belki de bunu gerçekten istemiyordum diye düşünürüm.", line: "varolus" },
    ],
  },
  {
    question: "Yakın bir dostunuz, duymak istemeyeceği bir konuda fikrinizi sordu.",
    answers: [
      { text: "Dayanaklarımı sıralar, kararı ona bırakırım.", line: "rasyonalist" },
      { text: "Önce onun bu soruyu neden sorduğunu anlamaya çalışırım.", line: "varolus" },
      { text: "Sakin ve kısa söylerim; tepkisi benim denetimimde değil.", line: "stoaci" },
    ],
  },
  {
    question: "Bir yıl boyunca kimseye hesap vermeden yaşayabilirsiniz. İlk ne yaparsınız?",
    answers: [
      { text: "Hiç bilmediğim bir yerde baştan başlarım.", line: "varolus" },
      { text: "Sade bir düzen kurar, ona her gün uyarım.", line: "stoaci" },
      { text: "Yıllardır merak ettiğim bir konuyu temelden öğrenirim.", line: "rasyonalist" },
    ],
  },
];

export const LINES: Record<Line, { name: string; reading: string; profile: string }> = {
  stoaci: { name: "Stoacı çizgi", reading: "Fırtınayı durdurmaya değil, dümeni tutmaya çalışıyorsunuz. Sizin için güç, olanı olduğu gibi görüp kendi payınıza düşeni iyi yapmak. Kısa bölümlü, döne döne okunan kitaplar size iyi gelir.", profile: "olanı sakinlikle karşılayan" },
  rasyonalist: { name: "Rasyonalist çizgi", reading: "Bir şeyi sevmeden önce anlamak istiyorsunuz. İyi kurulmuş bir soru sizi hazır bir yanıttan daha çok heyecanlandırıyor. Adım adım kurulan, itiraz etmenize yer bırakan kitaplar size göre.", profile: "sorusunu iyi kuran" },
  varolus: { name: "Varoluşçu ve hikmet arayan çizgi", reading: "Seçimlerinizin arkasındaki anlamı merak ediyorsunuz. Kesin yanıtlar yerine sizi kendinizle baş başa bırakan metinler ilginizi çekiyor. Altı çizilecek cümlesi bol kitaplara yakınsınız.", profile: "anlamın peşinden giden" },
};

/** Baraj sırası: eşitlikte son verilen yanıt ağır basar. */
export function lineOf(answers: readonly Line[]): Line {
  const weight = (line: Line) => answers.filter((answer) => answer === line).length + answers.lastIndexOf(line) / 10;
  return [...new Set(answers)].toSorted((a, b) => weight(b) - weight(a))[0] ?? "stoaci";
}

type Suspect = { id: string; name: string; role: string; statement: string; /** Elenme gerekçesi veya çözüm. */ verdict: string };

/** Özgün, tek çözümlü kısa vaka. Çözüm yalnızca dört ipucundan çıkarılabilir. */
export const CASE = {
  title: "Kayıp Sayfa",
  summary: "Yağmurlu bir gece. Okuma salonundaki kilitli vitrinden, el yazması bir seyahat defterinin tek sayfası kayboldu. Yağmur saat 20.00'de başladı ve hiç dinmedi. Vitrinin yedek anahtarı salondaki masanın çekmecesindeydi; yani sayfayı alan, vitrin açıldığı anda salondaydı.",
  clues: [
    { id: "nem", title: "Nem ölçer", text: "Vitrinin içindeki nem ölçer, kapağın saat 21.18'de bir kez açılıp kapandığını kaydetmiş." },
    { id: "kurye", title: "Kurye defteri", text: "Gece görevlisi 21.10 ile 21.30 arasında sokak kapısında on iki koli teslim almış. Kurye her koli için ayrı imza ve saat yazdırmış." },
    { id: "asansor", title: "Asansör kaydı", text: "Asansör 20.50 ile 22.35 arasında hiç hareket etmemiş. Merdiven kapısı da her akşam 20.45'te kilitleniyor." },
    { id: "semsiye", title: "Şemsiyelik", text: "22.30'da şemsiyelikte üç şemsiye var. İkisinin altında su birikmiş, koleksiyonerinki ise kupkuru." },
  ],
  suspects: [
    { id: "restorator", name: "Nermin Aksoy", role: "Restoratör", statement: "“Saat sekiz buçuktan on bire çeyrek kalaya kadar beşinci kattaki atölyedeydim.”", verdict: "Asansör hiç kalkmamış, merdiven kapısı kilitliymiş. 21.18'de beşinci kattan salona inmesi mümkün değil." },
    { id: "koleksiyoner", name: "Kemal Tunalı", role: "Koleksiyoner", statement: "“Yağmurda yürüyerek geldim, 22.30'da kapıdan girdim. Sayfanın kaybolduğunu burada öğrendim.”", verdict: "" },
    { id: "gorevli", name: "Selin Yurt", role: "Gece görevlisi", statement: "“Dokuzu on geçe kurye geldi, yirmi dakika kapıdan ayrılamadım.”", verdict: "21.18'de sokak kapısında kolileri tek tek imzalıyormuş. Aynı anda salonda olamaz." },
  ] satisfies Suspect[],
  culprit: "koleksiyoner",
  solution: "Yağmur sekizden beri hiç dinmedi. 22.30'da yürüyerek gelen birinin şemsiyesi kuru olamaz. Kemal Tunalı yağmurdan önce içeri girmiş, salonda beklemiş ve 21.18'de vitrini açmış; Nermin Aksoy atölyede, Selin Yurt ise kapıdaymış. Kayıp sayfa, hiç açılmamış şemsiyenin içinden çıktı.",
} as const;

export type Mood = Extract<Intent, "yagmurlu" | "solukta" | "derin">;
export const MOODS: Record<Mood, { label: string; hint: string; reason: string; profile: string }> = {
  yagmurlu: { label: "Yağmurlu gece", hint: "Loş, içe dönük, biraz tekinsiz", reason: "Gece, yalnızlık, aşk ve gizem taşıyan kitaplar", profile: "loş ve içe dönük hikâyeleri seven" },
  solukta: { label: "Tek solukta", hint: "Bir akşama sığsın", reason: "Kısa ve sürükleyici kitaplar", profile: "bir akşamda biten kitaplara uzanan" },
  derin: { label: "Ağır ve derin", hint: "Haftalarca benimle kalsın", reason: "Uzun soluklu, vicdan ve inanç üzerine kitaplar", profile: "uzun soluklu metinlerden çekinmeyen" },
};

export type Era = Extract<Intent, "antik" | "yollar" | "bilim" | "gelecek">;
export const ERAS: Record<Era, { when: string; label: string; hint: string; profile: string }> = {
  antik: { when: "MÖ 400 – 200", label: "Antik dünya", hint: "Yunan ve Roma'nın soruları", profile: "köklere inmeyi seven" },
  yollar: { when: "1600'ler", label: "Yollar ve şehirler", hint: "Seyyahlar, çarşılar, uzak kıyılar", profile: "yola çıkmaya hazır" },
  bilim: { when: "1800'ler", label: "Bilimin uyanışı", hint: "Gözlem, evrim, icatlar", profile: "dünyayı gözleyerek anlayan" },
  gelecek: { when: "Yarın", label: "Gelecek düşleri", hint: "Makineler, uzay, zaman", profile: "yarını merak eden" },
};
