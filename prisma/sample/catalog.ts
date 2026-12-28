/**
 * Örnek katalog. Eserler ve yazarlar gerçektir ve telif süresi dolmuştur; yayınevleri, fiyatlar,
 * sayfa sayıları, ISBN'ler ve kapaklar MasterStore için hazırlanmış örnek veridir.
 * Canlıya geçmeden önce kendi kataloğunuzla değiştirin (bkz. README, "Kendi kitaplarınızı ekleme").
 */
export const PUBLISHERS = [
  { name: "Kuzey Rafı Yayınları", description: "Türk edebiyatının kurucu metinlerini okur dostu baskılarla yayımlayan örnek yayınevi." },
  { name: "Lodos Kitap", description: "Dünya klasiklerini yeni çevirilerle sunan örnek yayınevi." },
  { name: "Pergel Yayınevi", description: "Felsefe, tarih ve bilim kitaplarına odaklanan örnek yayınevi." },
  { name: "Uçurtma Çocuk", description: "Çocuklar ve gençler için macera ve masal kitapları yayımlayan örnek yayınevi." },
] as const;

export const CATEGORIES = [
  { name: "Edebiyat", description: "Türk ve dünya edebiyatından romanlar, öyküler ve şiirler.", children: [
    { name: "Türk Edebiyatı", description: "Tanzimat'tan Cumhuriyet'e Türkçenin büyük romanları." },
    { name: "Dünya Klasikleri", description: "Her kuşağın yeniden okuduğu romanlar." },
    { name: "Öykü", description: "Kısa ama uzun süre akılda kalan metinler." },
    { name: "Şiir", description: "Türkçenin sesini kuran dizeler." },
  ] },
  { name: "Polisiye ve Bilim Kurgu", description: "Çözülmeyi bekleyen suçlar ve henüz yaşanmamış gelecekler.", children: [
    { name: "Polisiye", description: "Dedektifler, ipuçları ve son sayfaya kadar süren merak." },
    { name: "Bilim Kurgu", description: "Türün kurucularından zaman, uzay ve bilim üzerine romanlar." },
  ] },
  { name: "Düşünce", description: "Felsefe, deneme, tarih ve bilim.", children: [
    { name: "Felsefe", description: "Antik Yunan'dan modern çağa temel metinler." },
    { name: "Deneme", description: "Yazarın kendi üzerine düşündüğü sayfalar." },
    { name: "Tarih ve Gezi", description: "Geçmişi yaşayanların ve yolda olanların kaleminden." },
    { name: "Popüler Bilim", description: "Dünyaya bakışımızı değiştiren çalışmalar." },
  ] },
  { name: "Çocuk ve Gençlik", description: "Birlikte okunacak masallar ve ilk büyük maceralar.", children: [
    { name: "Masal", description: "Uyku öncesi için klasik masallar." },
    { name: "Macera", description: "Denizde, karda ve hayal ülkelerinde geçen serüvenler." },
  ] },
] as const;

export const AUTHORS: Record<string, string> = {
  "Sabahattin Ali": "1907-1948 yılları arasında yaşayan romancı ve öykücü. Toplumsal gerçekçi öyküleri ve iç dünyayı işleyen romanlarıyla Türk edebiyatının en çok okunan yazarlarından.",
  "Halid Ziya Uşaklıgil": "Servet-i Fünun döneminin büyük romancısı (1866-1945). Batılı anlamda Türk romanının kurucularından sayılır.",
  "Mehmet Rauf": "1875-1931 yılları arasında yaşadı. Türk edebiyatının ilk psikolojik romanı kabul edilen Eylül'ün yazarı.",
  "Recaizade Mahmut Ekrem": "Tanzimat dönemi şair, romancı ve eleştirmeni (1847-1914).",
  "Ömer Seyfettin": "Modern Türk kısa öyküsünün kurucularından (1884-1920). Yalın Türkçenin savunucusu.",
  "Mehmet Akif Ersoy": "İstiklal Marşı'nın şairi (1873-1936).",
  "Ahmet Haşim": "Sembolizmin Türk şiirindeki en önemli temsilcisi (1887-1933).",
  "Evliya Çelebi": "17. yüzyılda kırk yılı aşkın süre gezen seyyah. On ciltlik Seyahatname'nin yazarı.",
  "Fyodor Dostoyevski": "Rus romancı (1821-1881). İnsan ruhunun çatışmalarını romanın merkezine taşıdı.",
  "Lev Tolstoy": "Rus romancı ve düşünür (1828-1910).",
  "Franz Kafka": "Prag doğumlu yazar (1883-1924). Yabancılaşma ve bürokrasi üzerine metinleri 20. yüzyıl edebiyatını biçimlendirdi.",
  "Jane Austen": "İngiliz romancı (1775-1817). İnce mizahı ve toplum gözlemiyle tanınır.",
  "Victor Hugo": "Fransız şair, romancı ve oyun yazarı (1802-1885).",
  "Gustave Flaubert": "Fransız gerçekçiliğinin öncüsü (1821-1880).",
  "Oscar Wilde": "İrlandalı oyun yazarı, şair ve romancı (1854-1900).",
  "Mary Shelley": "İngiliz yazar (1797-1851). Frankenstein ile bilim kurgunun ilk örneklerinden birini verdi.",
  "H. G. Wells": "İngiliz yazar (1866-1946). Zaman yolculuğu ve uzaylı istilası gibi temaları romana taşıdı.",
  "Jules Verne": "Fransız yazar (1828-1905). Bilim ve keşif merakını macera romanına dönüştürdü.",
  "Arthur Conan Doyle": "Sherlock Holmes'un yaratıcısı İskoç yazar ve hekim (1859-1930).",
  "Platon": "Antik Yunan filozofu (MÖ 427-347). Sokrates'in öğrencisi, Akademi'nin kurucusu.",
  "Marcus Aurelius": "Roma imparatoru ve Stoacı düşünür (121-180).",
  "Friedrich Nietzsche": "Alman filozof (1844-1900). Ahlak, kültür ve değerler üzerine keskin eleştirileriyle tanınır.",
  "Michel de Montaigne": "Fransız yazar (1533-1592). Deneme türünün kurucusu.",
  "Charles Darwin": "İngiliz doğa bilimci (1809-1882). Doğal seçilim kuramını ortaya koydu.",
  "Lewis Carroll": "İngiliz yazar ve matematikçi (1832-1898).",
  "Carlo Collodi": "İtalyan yazar ve gazeteci (1826-1890). Pinokyo'nun yaratıcısı.",
  "Hans Christian Andersen": "Danimarkalı masal yazarı (1805-1875).",
  "Jack London": "Amerikalı yazar (1876-1916). Doğa ve hayatta kalma üzerine romanlarıyla tanınır.",
};

export type SampleBook = {
  title: string;
  author: keyof typeof AUTHORS & string;
  publisher: 0 | 1 | 2 | 3;
  categories: [string, ...string[]];
  pages: number;
  year: number;
  /** TL */
  price: number;
  listPrice?: number;
  stock: number;
  featured?: boolean;
  hardcover?: boolean;
  description: string;
};

export const BOOKS: SampleBook[] = [
  { title: "Kürk Mantolu Madonna", author: "Sabahattin Ali", publisher: 0, categories: ["Türk Edebiyatı"], pages: 176, year: 2024, price: 129.9, stock: 48, featured: true, description: "Sessiz memur Raif Efendi'nin geride bıraktığı defter, 1920'lerin Berlin'inde başlayan bir aşkı anlatır. Bir sergide gördüğü tabloya, sonra da tablodaki kadına, Maria Puder'e tutulan genç bir adamın hikâyesi. Yalnızlık, çekingenlik ve kaçırılmış bir hayat üzerine, bir oturuşta okunan bir roman." },
  { title: "Kuyucaklı Yusuf", author: "Sabahattin Ali", publisher: 0, categories: ["Türk Edebiyatı"], pages: 232, year: 2023, price: 145, stock: 30, description: "Anne babası öldürülen Yusuf, kaymakamın yanında büyür; kasabanın yazılı olmayan kurallarına ise hiç alışamaz. Muazzez'e duyduğu sevgi, onu Edremit'in güç sahipleriyle karşı karşıya getirir. Taşra hayatını ve adaletsizliği yalın bir dille anlatan güçlü bir roman." },
  { title: "İçimizdeki Şeytan", author: "Sabahattin Ali", publisher: 0, categories: ["Türk Edebiyatı"], pages: 264, year: 2024, price: 155, listPrice: 185, stock: 22, description: "Ömer, vapurda gördüğü Macide'ye ilk bakışta bağlanır. Ama iradesizliği ve çevresindeki sözde aydınlar, bu aşkı yavaş yavaş kemirir. İstanbul'da geçen roman, insanın kendi zayıflığına nasıl bahane bulduğunu sorgular." },
  { title: "Değirmen", author: "Sabahattin Ali", publisher: 0, categories: ["Öykü", "Türk Edebiyatı"], pages: 144, year: 2022, price: 98, stock: 26, description: "Yazarın ilk öykü kitabı. Bir değirmencinin kızına âşık olan Atmaca'dan taşra insanlarına uzanan öykülerde tutku, yoksulluk ve hayal kırıklığı iç içe geçer." },
  { title: "Aşk-ı Memnu", author: "Halid Ziya Uşaklıgil", publisher: 0, categories: ["Türk Edebiyatı"], pages: 416, year: 2024, price: 189, listPrice: 229, stock: 35, featured: true, description: "Boğaz'daki bir yalıda, kendinden yaşça büyük Adnan Bey'le evlenen Bihter'in Behlül'le yaşadığı yasak aşk. Servet-i Fünun'un başyapıtı, bir ailenin ağır ağır çözülüşünü incelikle anlatır." },
  { title: "Mai ve Siyah", author: "Halid Ziya Uşaklıgil", publisher: 0, categories: ["Türk Edebiyatı"], pages: 352, year: 2023, price: 169, stock: 18, description: "Şair olmak isteyen genç gazeteci Ahmet Cemil'in mavi hayalleri, matbaanın ve geçim derdinin siyahına karışır. Hayalle gerçek arasındaki mesafe üzerine, bir kuşağın romanı." },
  { title: "Eylül", author: "Mehmet Rauf", publisher: 0, categories: ["Türk Edebiyatı"], pages: 288, year: 2023, price: 139.9, stock: 20, description: "Suat, Süreyya ve Necip arasında hiç dile getirilmeyen bir aşk. Olaydan çok duyguların izini süren Eylül, Türk edebiyatının ilk psikolojik romanı kabul edilir." },
  { title: "Araba Sevdası", author: "Recaizade Mahmut Ekrem", publisher: 0, categories: ["Türk Edebiyatı"], pages: 256, year: 2022, price: 125, stock: 0, description: "Alafranga züppe Bihruz Bey, Çamlıca'da gördüğü sarışın kadına tutulur; ne var ki her şeyi yanlış anlamıştır. Yanlış batılılaşmayı mizahla işleyen, realist Türk romanının ilk örneklerinden." },
  { title: "Kaşağı ve Seçme Öyküler", author: "Ömer Seyfettin", publisher: 3, categories: ["Öykü", "Türk Edebiyatı"], pages: 160, year: 2024, price: 89.9, stock: 60, description: "Kırılan bir kaşağının ardından söylenen yalan ve geç kalan bir pişmanlık. Kaşağı, Falaka, Forsa ve Diyet gibi öyküleri bir araya getiren, çocukların ve yetişkinlerin birlikte okuyabileceği bir seçki." },
  { title: "Safahat", author: "Mehmet Akif Ersoy", publisher: 0, categories: ["Şiir"], pages: 608, year: 2023, price: 245, stock: 16, hardcover: true, description: "Yedi kitaplık şiir külliyatı. Sokaktaki insanın derdinden bir milletin varoluş mücadelesine uzanan dizeler, sade ve güçlü bir anlatımla bir araya geliyor." },
  { title: "Piyale", author: "Ahmet Haşim", publisher: 0, categories: ["Şiir"], pages: 96, year: 2022, price: 79.9, stock: 24, description: "Akşam, göl, karanfil ve sonbahar. Şairin şiir anlayışını özetleyen ünlü önsözüyle birlikte, Türkçenin en müzikli kitaplarından biri." },
  { title: "Seyahatname'den Seçmeler", author: "Evliya Çelebi", publisher: 2, categories: ["Tarih ve Gezi"], pages: 384, year: 2024, price: 210, stock: 14, description: "17. yüzyıl Osmanlı şehirleri, çarşıları, yemekleri ve efsaneleri. Kırk yıl süren bir yolculuğun en renkli bölümleri, günümüz Türkçesine yakın bir dille." },
  { title: "Suç ve Ceza", author: "Fyodor Dostoyevski", publisher: 1, categories: ["Dünya Klasikleri"], pages: 688, year: 2024, price: 239, listPrice: 289, stock: 42, featured: true, description: "Yoksul öğrenci Raskolnikov, bir cinayeti haklı çıkaracak bir düşünceye inanır. Asıl sorgu ise suçtan sonra, kendi vicdanında başlar. Petersburg'un bunaltıcı yazında geçen, gerilimi hiç düşmeyen bir başyapıt." },
  { title: "Karamazov Kardeşler", author: "Fyodor Dostoyevski", publisher: 1, categories: ["Dünya Klasikleri"], pages: 1024, year: 2023, price: 329, stock: 12, hardcover: true, description: "Bir baba, üç oğul ve bir cinayet. İnanç, özgürlük ve sorumluluk üzerine yazılmış en büyük romanlardan biri; yazarın son ve en kapsamlı eseri." },
  { title: "Beyaz Geceler", author: "Fyodor Dostoyevski", publisher: 1, categories: ["Dünya Klasikleri", "Öykü"], pages: 96, year: 2024, price: 75, stock: 70, description: "Petersburg'un kararmayan gecelerinde yalnız bir hayalperest, Nastenka ile karşılaşır. Dört gece süren kısa ve kırılgan bir aşk hikâyesi; Dostoyevski'ye başlamak için güzel bir kapı." },
  { title: "Anna Karenina", author: "Lev Tolstoy", publisher: 1, categories: ["Dünya Klasikleri"], pages: 960, year: 2023, price: 319, stock: 15, hardcover: true, description: "Anna'nın Vronski'ye duyduğu tutku ile Levin'in hayata anlam arayışı yan yana ilerler. Evlilik, aşk ve toplum baskısı üzerine geniş soluklu bir roman." },
  { title: "İnsan Ne ile Yaşar", author: "Lev Tolstoy", publisher: 1, categories: ["Öykü", "Dünya Klasikleri"], pages: 112, year: 2024, price: 69.9, stock: 85, featured: true, description: "Yoksul bir ayakkabıcı, yol kenarında bulduğu yabancıyı evine alır. Sevgi, merhamet ve dayanışma üzerine yalın öyküler; kısa ama iç ısıtan bir kitap." },
  { title: "Dönüşüm", author: "Franz Kafka", publisher: 1, categories: ["Dünya Klasikleri", "Öykü"], pages: 104, year: 2024, price: 72, stock: 90, featured: true, description: "Gregor Samsa bir sabah kendini dev bir böceğe dönüşmüş bulur. Ailesinin ona bakışı da onunla birlikte dönüşür. Yabancılaşma üzerine yazılmış en çarpıcı kısa anlatı." },
  { title: "Dava", author: "Franz Kafka", publisher: 1, categories: ["Dünya Klasikleri"], pages: 256, year: 2023, price: 135, stock: 28, description: "Josef K. bir sabah tutuklanır, ama neyle suçlandığını kimse söylemez. Görünmez bir mahkemenin koridorlarında ilerleyen, tekinsiz ve çok katmanlı bir roman." },
  { title: "Gurur ve Önyargı", author: "Jane Austen", publisher: 1, categories: ["Dünya Klasikleri"], pages: 416, year: 2024, price: 179, listPrice: 215, stock: 33, featured: true, description: "Elizabeth Bennet ile Bay Darcy birbirlerini yanlış tanımakta ısrar eder. Zeki diyalogları ve ince mizahıyla, ilk izlenimin yanıltıcılığı üzerine unutulmaz bir aşk romanı." },
  { title: "Sefiller", author: "Victor Hugo", publisher: 1, categories: ["Dünya Klasikleri"], pages: 1232, year: 2022, price: 389, listPrice: 459, stock: 9, hardcover: true, description: "Bir somun ekmek yüzünden kürek mahkûmu olan Jean Valjean'ın yeniden insan olma mücadelesi. Yoksulluk, adalet ve merhamet üzerine dev bir roman." },
  { title: "Madame Bovary", author: "Gustave Flaubert", publisher: 1, categories: ["Dünya Klasikleri"], pages: 400, year: 2023, price: 175, stock: 17, description: "Okuduğu romanlardaki hayatı arayan Emma, taşradaki evliliğinde boğulur. Hayal ile gerçek arasındaki uçurumu acımasız bir berraklıkla anlatan gerçekçi klasik." },
  { title: "Dorian Gray'in Portresi", author: "Oscar Wilde", publisher: 1, categories: ["Dünya Klasikleri"], pages: 272, year: 2024, price: 142, stock: 25, featured: true, description: "Dorian genç kalırken, portresi onun yerine yaşlanır ve suçlarının izini taşır. Güzellik, haz ve vicdan üzerine parlak diyaloglarla örülü karanlık bir roman." },
  { title: "Frankenstein", author: "Mary Shelley", publisher: 1, categories: ["Bilim Kurgu", "Dünya Klasikleri"], pages: 288, year: 2023, price: 138, stock: 21, description: "Genç bilim insanı Victor Frankenstein hayat yaratır, sonra yarattığından kaçar. Sorumluluk ve yalnızlık üzerine kurulu, bilim kurgunun ilk büyük romanı." },
  { title: "Zaman Makinesi", author: "H. G. Wells", publisher: 1, categories: ["Bilim Kurgu"], pages: 144, year: 2024, price: 92, stock: 38, featured: true, description: "Bir mucit sekiz yüz bin yıl sonrasına gider ve insanlığın ikiye ayrıldığını görür. Gelecek üzerinden kendi çağını sorgulayan, kısa ve sürükleyici bir bilim kurgu klasiği." },
  { title: "Dünyalar Savaşı", author: "H. G. Wells", publisher: 1, categories: ["Bilim Kurgu"], pages: 240, year: 2023, price: 128, stock: 19, description: "Marslıların üç ayaklı makineleri İngiltere kırsalına iner. Uygarlığın birkaç gün içinde nasıl dağıldığını anlatan, uzaylı istilası türünün kurucu romanı." },
  { title: "Denizler Altında Yirmi Bin Fersah", author: "Jules Verne", publisher: 3, categories: ["Macera", "Bilim Kurgu"], pages: 448, year: 2024, price: 165, listPrice: 195, stock: 29, description: "Profesör Aronnax, gizemli Kaptan Nemo'nun denizaltısı Nautilus'ta okyanusların derinliklerini keşfe çıkar. Dev ahtapotlar, batık şehirler ve özgürlük arayışı." },
  { title: "Kızıl Dosya", author: "Arthur Conan Doyle", publisher: 1, categories: ["Polisiye"], pages: 176, year: 2024, price: 99.9, stock: 44, featured: true, description: "Sherlock Holmes ile Doktor Watson'ın ilk karşılaşması ve boş bir evde bulunan bir ceset. Duvarda kanla yazılmış tek bir kelimeden başlayan, dedektif romanının mihenk taşı." },
  { title: "Baskerville'lerin Köpeği", author: "Arthur Conan Doyle", publisher: 1, categories: ["Polisiye"], pages: 232, year: 2023, price: 119, stock: 31, description: "Sisli bozkırda dolaşan hayalet bir tazı ve lanetli bir aile. Holmes ve Watson, batıl inanç ile soğukkanlı bir cinayet planını ayırmaya çalışır. Serinin en atmosferik macerası." },
  { title: "Dörtlerin İmzası", author: "Arthur Conan Doyle", publisher: 1, categories: ["Polisiye"], pages: 168, year: 2022, price: 95, listPrice: 115, stock: 4, description: "Her yıl postayla gelen bir inci, kayıp bir hazine ve tahta bacaklı bir adam. Thames üzerinde soluk kesen bir kovalamacayla biten ikinci Sherlock Holmes romanı." },
  { title: "Devlet", author: "Platon", publisher: 2, categories: ["Felsefe"], pages: 432, year: 2023, price: 185, stock: 23, description: "Adalet nedir? Sokrates'in bu basit sorusu, ideal toplum, eğitim ve bilgi üzerine Batı felsefesinin en etkili metnine dönüşür. Ünlü mağara benzetmesi de burada." },
  { title: "Kendime Düşünceler", author: "Marcus Aurelius", publisher: 2, categories: ["Felsefe"], pages: 192, year: 2024, price: 109, stock: 55, featured: true, description: "Bir Roma imparatorunun yalnızca kendisi için tuttuğu notlar. Zor günlerde sakin kalmak, elinde olanla olmayanı ayırmak ve iyi yaşamak üzerine Stoacı öğütler." },
  { title: "Böyle Söyledi Zerdüşt", author: "Friedrich Nietzsche", publisher: 2, categories: ["Felsefe"], pages: 368, year: 2023, price: 168, stock: 20, description: "Dağdan inen Zerdüşt insanlara üst insanı anlatır. Şiirle felsefe arasında duran, değerleri yeniden düşünmeye çağıran sarsıcı bir kitap." },
  { title: "Denemeler", author: "Michel de Montaigne", publisher: 2, categories: ["Deneme", "Felsefe"], pages: 320, year: 2024, price: 149, listPrice: 179, stock: 36, featured: true, description: "Dostluk, korku, okumak, yaşlanmak. Montaigne kendini anlatırken insanı anlatır. İstediğiniz sayfadan açıp okuyabileceğiniz, beş yüz yıllık bir sohbet." },
  { title: "Türlerin Kökeni", author: "Charles Darwin", publisher: 2, categories: ["Popüler Bilim"], pages: 544, year: 2022, price: 229, stock: 11, hardcover: true, description: "Doğal seçilim yoluyla evrim düşüncesini ortaya koyan, canlılara bakışımızı kökten değiştiren çalışma. Gözlem ve sabırla örülmüş bir bilim klasiği." },
  { title: "Alice Harikalar Diyarında", author: "Lewis Carroll", publisher: 3, categories: ["Macera", "Masal"], pages: 136, year: 2024, price: 94, stock: 47, featured: true, description: "Alice, telaşlı beyaz tavşanın peşinden bir deliğe düşer ve mantığın tersine işlediği bir ülkeye varır. Kelime oyunlarıyla dolu, her yaştan okurun yeniden döndüğü bir macera." },
  { title: "Pinokyo", author: "Carlo Collodi", publisher: 3, categories: ["Masal", "Macera"], pages: 184, year: 2023, price: 88, stock: 40, description: "Marangoz Geppetto'nun yonttuğu kukla canlanır ve gerçek bir çocuk olmak için uzun bir yola çıkar. Yalanların bedelini ve iyiliğin gücünü anlatan klasik masal." },
  { title: "Andersen'den Masallar", author: "Hans Christian Andersen", publisher: 3, categories: ["Masal"], pages: 208, year: 2024, price: 119, stock: 52, hardcover: true, description: "Küçük Deniz Kızı, Çirkin Ördek Yavrusu, Kibritçi Kız ve Kurşun Asker. Uyku öncesi birlikte okumak için on iki masal." },
  { title: "Vahşetin Çağrısı", author: "Jack London", publisher: 3, categories: ["Macera", "Dünya Klasikleri"], pages: 152, year: 2023, price: 86, stock: 34, description: "Evcil köpek Buck, altına hücum günlerinde Alaska'ya kaçırılır ve kızak köpekleri arasında hayatta kalmayı öğrenir. Doğanın sesine kulak veren kısa ve güçlü bir roman." },
  { title: "Martin Eden", author: "Jack London", publisher: 1, categories: ["Dünya Klasikleri"], pages: 448, year: 2024, price: 182, stock: 27, description: "Genç denizci Martin, sevdiği kadına layık olmak için kendini yazarlığa adar. Kendi kendini yetiştirmenin, hırsın ve başarının bedelini anlatan yarı otobiyografik roman." },
];
