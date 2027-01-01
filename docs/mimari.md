# Mimari

```
src/
  app/          Sayfalar ve API uçları: (store) mağaza, yonetim panel, api
  components/   Arayüz; veritabanına erişmez
  content/      Yardım ve sözleşme metinleri
  modules/      İş kuralları (auth, cart, catalog, orders, payments, chatbot, admin ...)
  lib/          Ortak yardımcılar (env, db, hata, günlük, para, hız sınırı ...)
  tower/        Ana sayfanın 3D kule görünümü
  proxy.ts      Güvenlik başlıkları ve www yönlendirmesi
prisma/         Şema, göçler, örnek katalog
scripts/        Yönetici oluşturma, CSV, yedekleme
tests/          unit, integration, e2e, support (sahte servisler)
```

Akış: form → sunucu eylemi (`actions.ts`: yetki, Zod doğrulaması, hız sınırı) → servis (`service.ts`: iş kuralı, işlem) → Prisma. Beklenen hatalar `AppError` ile taşınır ve okura Türkçe iletiyle döner; beklenmeyenler günlüğe yazılır, okur ayrıntı görmez.

## Veritabanı

| Alan | Tablolar |
| --- | --- |
| Üyelik | `User` (rol: CUSTOMER, STAFF, ADMIN), `Session`, `AuthToken`, `Address` |
| Katalog | `Book`, `Author`, `Publisher`, `Category`, `BookAuthor`, `BookCategory` |
| Stok | `Inventory`, `InventoryMovement` (her değişikliğin defteri) |
| Sepet ve indirim | `Cart`, `CartItem`, `Discount` |
| Sipariş | `Order`, `OrderItem` (fiyat ve ad sipariş anında dondurulur), `OrderEvent`, `Shipment` |
| Ödeme | `Payment`, `Refund` |
| İçerik ve yönetim | `Review`, `NewsletterSubscriber`, `ChatUsage`, `AuditLog` |
| Altyapı | `RateLimit`, `CacheEntry` |

Şema yalnızca göçlerle değişir. Tutarlar kuruş cinsinden tam sayıdır. Arama, Türkçe karakterleri sadeleştirilmiş `searchText` sütununda `pg_trgm` diziniyle yapılır.

## Kararlar

- **Stok**, sipariş oluşturulurken tek koşullu SQL ile düşer; son kitabı iki kişi alamaz. Kart siparişi 45 dakika, havale 3 gün ayrılır, süre dolunca zamanlanmış görev stoğu geri verir.
- **Ödeme sonucu** için tek kaynak `syncIyzicoPayment` işlevidir; tarayıcı dönüşü, bildirim ve görev aynı işlevi çağırır, sonuç bir kez işlenir. Uyuşmazlıkta sipariş ilerlemez, panelde uyarı çıkar.
- **İptalden sonra gelen ödeme** stok varsa siparişi canlandırır, yoksa yöneticiye iade uyarısı bırakır.
- **İade** önce kaydedilir, sonra iyzico'ya gönderilir. Yanıt gelmezse tutar kilitlenir ve yöneticiden iyzico panelini kontrol edip sonucu işaretlemesi istenir; çift iade önlenir.
- **Personel** (STAFF) katalog, stok, sipariş ve yorumları yönetir. Para, indirim, rapor ve kullanıcı işlemleri yalnızca yöneticinindir. Yetki her sayfada ve her eylemde sunucuda denetlenir, eylemler `AuditLog` tablosuna yazılır.
- **Sayfalar istekte çizilir**: nonce tabanlı içerik güvenliği politikası (CSP) önceden üretilmiş HTML ile çalışmaz. Katalog sorguları 5 dakika önbelleklenir ve panelde değişiklik olunca hemen yenilenir.

## 3D kule

Ana sayfa iki görünümlüdür. Sunucu klasik vitrini her zaman çizer; kule onun üstüne açılır ve altındaki sayfayı `inert` yapar. Arama motorları, betiksiz tarayıcılar ve 3D çizemeyen cihazlar aynı içeriği görür. Tercih `ms_vitrin` çerezinde durur; `src/tower/tower-gate.tsx` geçişi yönetir. Klasik görünümde 3D kodu indirilmez.

| Klasör | İş |
| --- | --- |
| `adapters/` | Kategori → kat dağılımı, kat verisi, görünüm tercihi |
| `scene/` | Kule, şehir, gölgelendiriciler, kalite kademeleri |
| `scene/interior/` | Kat içleri: plan, malzeme, ışık, mobilya |
| `scene/textures/` | Prosedürel PBR dokuları ve yazı atlası |
| `scene/journey.ts` | Dışarıda, yolda, içeride, kesitte, meydanda: kameranın durum makinesi |
| `scene/cutaway.ts` | Kat kesiti: üst katların kalkması ve kapanması |
| `scene/room-viewer.ts` | 360° oda penceresinin kamerası ve pusulası |
| `controls/` | Yörünge, maket, 360° ve iç mekân kamerası, uçuş eğrileri, dokunma/fare girdisi |
| `time/` | Saat ve günün ışığı |
| `snapshots/` | Oda ve giriş kartlarının sahneden çekilen mini görselleri |
| `themes/` | Kategori adından temaya eşleştirme, köşe yerleşimi, filozof metinleri |
| `props/` | Zeytin ağacı, çatı katı eşyası, kubbe, sütun, banker lambası, büst, dedektif masası, küre, sürpriz paketler |
| `walk/` | Birinci şahıs yürüyüş: çarpışma, yol bulma, radar, yürüyüş kolu, tuşlar |
| `experiences/` | Deneyim panelleri, okuma masası çekmecesi, kütüphane pasaportu |
| `audio/` | Sentezlenen ortam sesi ve kısa sesler; bütün ayarlar `audio/config.ts` içindedir |
| `books/` | Gerçek kitaplar: kapak dokuları, raf yerleşimi, kitap seçimi, favoriler |
| `ui/` | Kuleye ait arayüz; katman (z-index) tablosu `tower.css` başındadır |

- **Katlar** kategori ağacından kurulur: altta lobi, üstünde en fazla beş kategori katı. Fazla kategori komşusuyla birleşir, az kategori alt kategorilerine ayrılır. En üstteki çatı katı (`isRoof`) başka katta olmayan bir koleksiyonu taşır; öyle bir koleksiyon yoksa çatı katı açılmaz. Kat kartındaki fiyat aralığı yayındaki kitaplardan hesaplanır. Kat verisi katalog önbelleğindedir; `expireCatalog()` kuleyi de yeniler.
- **Model veya doku dosyası yoktur.** Geometri ve dokular açılışta üretilir, şehir tohumlu olduğundan her açılışta aynıdır.
- **Çizim yükü** birleştirilmiş geometriyle sabit tutulur: aynı malzemeyi paylaşan parçalar `MeshBuilder` ile tek nesne olur. Yeni parça eklerken yeni `Mesh` açmayın.
- **Adres** tek yerden okunur ve yazılır: `ui/use-tower-address.ts`. Görünümler arası geçiş aynı geçmiş kaydını değiştirir; tek geri adım kuleye döndürür. Kanonik adres `/` kalır.

  | Adres | Görünüm |
  | --- | --- |
  | `/` | Kule |
  | `/?kat=N` | Katın içi |
  | `/?kat=N&gorunum=kesit` | Katın kesiti |
  | `/?gorunum=cati` | Çatı katının kesiti |
  | `/?gorunum=giris` | Meydan ve ana giriş |
  | `…&kitap=dava` | Üsttekilerden herhangi biri; okuma masasında o kitap açık |

  Okuma masası kendi geçmiş kaydını açar: geri tuşu önce yalnızca masayı kapatır. Masa açıkken başka yere gidilirse bu kayıt silinir, geçmişte fazladan adım kalmaz.

- **Kat içi iki biçimde durur.** Dışarıdan görünen kaba hâl bütün katlar için tek geometridir. Ayrıntılı kat (`scene/interior/`) yalnızca üzerine gelinince veya girilince kurulur, en çok iki tanesi bellekte kalır.
- **Hazırlık karelere yayılır.** Kurulum üreteç işlevleridir (`Task`); `TaskQueue` kare başına birkaç milisaniye çalıştırır. Yeni ve uzun bir adım eklerken araya `yield` koyun. 8 ms'yi aşan dilimler tarayıcının başarım panelinde `kule:` adıyla görünür. Kat hazır değilse uçuş camın önünde bekler.
- **İç mekâna three.js ışığı eklemeyin.** Işık sayısı değişince bütün gölgelendiriciler yeniden derlenir. Lambalar `interior/lighting.ts` içindeki dizidedir.
- **`three` sürümü sabittir.** 0.183 ve sonrası `@react-three/fiber` 9 ile konsola uyarı yazar, `postprocessing` ise 0.188'i desteklemez.

### Kat planı ve sonraki aşamaların kancaları

`scene/interior/plan.ts` içindeki `createFloorPlan(profile, level)` bir katın tek doğruluk kaynağıdır; GPU gerektirmez ve birim testlidir. Mobilya, temas gölgesi ve aşağıdaki veriler aynı plandan çıkar, birbirinden ayrışamaz.

| Aşama | Veri | Kullanım |
| --- | --- | --- |
| Yürüyüş | `surfaces`, `surfaceAt()` | Adım sesi: `wood`, `carpet`, `stone` |
| Yürüyüş | `colliders`, `ladderCollider()`, `walkLimits()` | Mobilya, kayar merdiven, raf, cam ve perde rayı sınırları |
| Radar ve deneyimler | `zones`, `waypoints`, `hotspots` | Bölge adları, bakış noktaları, tıklanan nesneler ve başında durulacak yer |
| Kat kesiti | `FloorInterior.roofGroup`, `cap` | Tavan, kubbe ve avizeler tek hamlede kalkar; `cap` kesilen çekirdeğin üstünü kapatır |
| Zaman | `interior/lighting.ts` içindeki `LIGHTING` | Lambaların, kubbenin ve huzmenin bütün renk ve şiddetleri |
| Oda pinleri ve 360° oda | `rooms` | `title`, `text`, `bounds`, `pin`, `cameraPose360`, `defaultHeadingDeg`, isteğe bağlı `panoramaUrl` |
| Gerçek kitaplar | `anchors`; katın `crowd`, `books` ve `covers` alanları | Kaide, sehpa, niş ve göz hizası raflardaki ön kapak yerleri; süs ciltlerinin göz ve raf sırası |
| Faz 5, perde | `FloorInterior.curtains[].gather` | 0 kapalı, 1 toplanmış; iki yan ayrı ağdır |
| Faz 5, şömine | `FloorInterior.fire.power` | 0 kor, 1 olağan, 1.6 harlı |
| Faz 5, lambalar | `lighting.uniforms.uSwitch` | Grup numaraları `interior/kit.ts` içindeki `SWITCH` |

Çatı katının planı ayrıdır (`scene/interior/roof-plan.ts`) ama aynı türü döndürür. Bir katın planını her zaman `planFor(floors, level)` ile alın; hangi planın kurulacağını o bilir.

### Zaman, kesit ve odalar

- **Saat tek bir sayıdır.** `time/clock.ts` içindeki `towerClock` 0 ile 1 arasında durur: 0 → 10:30, 0,50 → 17:45 (açılış), 0,72 → 18:55, 1 → 21:30. `time/daylight.ts` bu sayıdan gök, güneş, pus ve lamba değerlerini üretir.
- **Saat değişince yalnızca uniform yazılır.** Gölgelendirici derlenmez, yansıma haritası yeniden çekilmez, React yeniden çizilmez (saat yazısı ve simgeler dışında). Saate bağlı yeni bir ışık eklerken `SceneUniforms` içine bir değer koyun, `daylight.ts` içinde dört durağa da karşılık verin.
- **Kesit geometri kesmez.** Üst katlar `uCut` ile gölgelendiricide kalkıp erir, duvarlar `uClip` yüksekliğinde biter. Kesit tam açılınca üstteki katlar `setDrawRange` ile çizimden çıkar. Aynı anda tek katın ayrıntısı çizilir.
- **Tek tuval vardır.** 360° oda penceresi yeni bir WebGL bağlamı açmaz; sahnenin tuvali pencerenin içine taşınır, arkada sahnenin son karesi bulanık durur.
- **Gerçek panorama eklemek.** Dosyayı `public/` altına koyun ve `plan.ts` içinde odaya `panoramaUrl` verin. Dosya eşdikdörtgen (2:1) olmalı, ortası kuzeye (-Z) bakmalıdır. Dış adres kullanmayın, içerik güvenliği politikası engeller.
- **Mini görseller** (`snapshots/studio.ts`) 320×180 çekilir ve günün dilimi değişince yenilenir. Ana kareyi bekletmemek için pikseller eşzamansız okunur, her karede en çok bir çekim yapılır.
- **Renk ekrana yazılmadan süzülür.** Kabartma hesabı ender olarak tanımsız sayı (NaN) üretebilir. Tek bir tanımsız piksel, parlama ve yansıma üzerinden bütün kareyi karartır. Yeni bir ışıklı malzeme eklerken `SAFE_COLOR_GLSL` parçasını kullanın. `kule-kesit.spec.ts` katların karanlık kalmadığını denetler.

### Gerçek kitaplar

- **Veri.** `adapters/shelves.ts` rafı, aramayı, raf komşularını ve favori listesini okur; tarayıcı `/api/kule` ucunu kullanır (`tur=raf`, `ara`, `benzer`, `liste`, `kitap`). Raf yalnızca bulunulan kat için istenir. İstek düşerse raflar süs ciltleriyle kalır.
- **Yerleşim** (`books/shelf-layout.ts`) saf bir işlevdir ve birim testlidir. Öne çıkanlar kaideye, sehpaya ve nişlere gelir; her kitap kendi bölümünün plakası altında durur. Rafta bir kitabın **stoğundan fazla kopyası dizilmez**; tükenen kitabın tek sergi kopyası kalır. Başlıksız ciltler süstür, seçilemez. Aynı liste her açılışta aynı yere dizilir.
- **Kapaklar** (`books/cover-manager.ts`) tek bir doku dizisindedir (`DataArrayTexture`, en çok 64 katman). Bir kattaki bütün ön kapaklar tek çizim çağrısıdır ve bellek kapak sayısıyla büyümez. Dizi dolunca en eski kapak katmanını bırakır; ekrandaki katın kapakları sabittir. Görseller `/_next/image` üzerinden 256 (dokunmatikte 192) piksel gelir, karede en çok iki kapak yüklenir.
- **Görseli olmayan veya açılamayan kitap** gerçek adı, yazarı ve kapak rengiyle bez cilt alır (`books/cover-art.ts`). Çekmece ve listelerde aynı işi `SafeCover` yapar.
- **Sırtlar** yeni nesne değildir: gerçek kitap, kalınlığı en yakın süs ciltlerinin yerine geçer. Adlar katta tek bir yazı atlasındadır (ilk 50 kitap).
- **Seçim önceliği** (`TowerWorld.aim`): oda pinleri DOM öğesi olduğu için her zaman üsttedir; tematik köşe ve sürpriz masası kitaptan önce gelir; merdiven ve kat rehberi yalnızca kitabın önündeyse. Ekranda 15 pikselden küçük kapak ve 5 pikselden ince sırt seçilemez, bu yüzden kesite uzaktan bakarken kazara kitap yakalanmaz.
- **"Rafta Göster"** `Place.book` ile istenir; sahne kitabın yerini kendi bulur. Kitap, koleksiyon katında değil kendi kategorisinin katında gösterilir.
- **Favoriler** `books/favorites.ts` içindeki `favoritesAdapter` arkasındadır ve `localStorage` içinde `ms_favoriler` anahtarında durur. Yalnızca kimlik saklanır; fiyat ve stok her açılışta veritabanından okunur. Hesaba bağlı tabloya geçmek için yalnızca bu nesneyi değiştirin.

### Temalar ve deneyimler

`resolveThemeForSection()` kategori adını dört temadan birine bağlar; `assignThemes()` her kata bir köşe verir ve dört temanın da en az bir katta bulunmasını sağlar. Polisiye kategorisi yoksa vaka masası en uygun kurgu katına yerleşir. Her katta ayrıca sürpriz kitap masası vardır.

- **Kitaplar yalnızca veritabanındandır.** `adapters/picks.ts` rafı kategorilerden kurar, `picks-logic.ts` açıklama, tür ve sayfa sayısına göre sıralar. Tarayıcı `/api/kule` ucunu okur. Paketlenmiş kitabın adı ve kapağı, paket açılana dek sunucudan çıkmaz.
- **Vaka ve ikilem metinleri özgündür** (`experiences/content.ts`). Filozof sözleri kamu malı metinlerdendir, kaynakları panelde yazar.
- **Pasaport** `localStorage` içindeki `ms_pasaport` anahtarında durur, sunucuya gönderilmez.
- **Tematik eşya** katla birlikte kurulur ve bırakılır; katın `Kit` geometrisine katıldığı için çizim çağrısı artırmaz. Yalnızca dönen veya kayan parçalar ayrı ağdır.
- **Yeni köşe eklerken** engelleri `themes/layout.ts` içinde verin. `tests/unit/tower-walk.test.ts` her katta her temanın çakışmadığını ve bütün noktalara yürünebildiğini denetler.
- **Ölçüm.** `/?perf=1` köşede kare hızı, çizim çağrısı, üçgen ve piksel oranını gösterir; `?kat=` ile birlikte kullanılabilir.

Raflardaki süs kitapları bilerek başlıksızdır: katalogda olmayan bir kitap adı hiçbir yerde görünmez.

## Barındırma

Aynı kod hem kendi sunucunuzda (Docker) hem Vercel'de çalışır. Farklar tek yerde toplanır:

| Konu | Kendi sunucunuz | Vercel | Kod |
| --- | --- | --- | --- |
| Site adresi | `APP_URL` | `APP_URL`, yoksa projenin adresi | `src/lib/app-url.ts` |
| Kapaklar | `UPLOAD_DIR` klasörü | Vercel Blob | `src/modules/media/cover-store.ts` |
| Bağlantı | Doğrudan | Havuzlu; göçler `DATABASE_URL_UNPOOLED` ile | `src/lib/db.ts`, `prisma.config.ts` |
| Zamanlanmış görev | Compose, `POST` | `vercel.json`, `GET` | `src/app/api/cron/maintenance` |
| Göçler | `migrate` hizmeti | Derlemenin sonunda | `scripts/vercel-build.ts` |

- Kapaklar her iki durumda da `/media/covers` adresinden sunulur; içerik güvenliği politikası ve 3D kulenin doku yüklemesi değişmez.
- Havuz işlem kipinde çalışır: işlem dışında oturum durumu (`SET`, danışma kilidi, geçici tablo) kullanmayın. Saat dilimi bu yüzden veritabanının varsayılanıdır (`utc_timezone` göçü).
- Sunucusuz işlev yanıttan sonra durabilir. Beklenmeyen iş bırakmayın; gerekirse Next.js `after()` kullanın.

## Güvenlik özeti

Parolalar scrypt ile özetlenir. Oturum jetonunun yalnızca özeti saklanır, çerez `HttpOnly`, `SameSite=Lax`, canlıda `Secure` ve `__Host-` öneklidir. Bütün SQL parametrelidir. Yüklenen kapaklar yeniden kodlanır; dosyadaki gizli içerik ve EXIF atılır. Giriş, kayıt, parola, kupon, ödeme ve danışman uçlarında hız sınırı vardır. CSP, HSTS, `X-Frame-Options`, `nosniff` ve izin politikası başlıkları gönderilir.

## Gelecekte değişiklik yaparken

- Yeni ayar: `src/lib/env.ts` ve `.env.example`.
- Yeni yönetim eylemi: `runAdminAction(ad, yetki, işlev)`; doğrudan servis çağırmayın.
- Katalogu etkileyen eylemin sonunda `expireCatalog()` çağırın.
- `package.json` içindeki `overrides`, Prisma komut satırının dolaylı bağımlılıklarındaki güvenlik düzeltmeleri içindir; Prisma güncellenince gerekip gerekmediğine bakın.
