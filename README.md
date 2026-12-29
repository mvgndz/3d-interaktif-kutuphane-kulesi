# MasterStore

Türkçe çevrim içi kitabevi: katalog ve arama, üyelik, sepet, sipariş, iyzico ve havale ödemesi, kargo takibi, yönetim paneli ve Google Gemini destekli kitap danışmanı.

**Teknolojiler:** Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4, PostgreSQL 16, Prisma 7, Zod 4, three.js (ana sayfadaki 3D kule).

## Bilgisayarda çalıştırma

Gerekenler: Node.js 22.12 veya üstü, PostgreSQL 16 (ya da yalnızca veritabanı için Docker). Bilgisayara veritabanı kurmak istemiyorsanız [Vercel ve Neon](docs/vercel.md) yolunu izleyin.

1. Veritabanını hazırlayın. Docker ile:

   ```bash
   docker run -d --name masterstore-db -e POSTGRES_USER=masterstore -e POSTGRES_PASSWORD=yerel-parola -e POSTGRES_DB=masterstore -p 5432:5432 postgres:16-alpine
   ```

   Kendi PostgreSQL kurulumunuzda kullanıcıya veritabanı oluşturma yetkisi verin (testler geçici veritabanı açar):

   ```sql
   CREATE ROLE masterstore LOGIN CREATEDB PASSWORD 'yerel-parola';
   CREATE DATABASE masterstore OWNER masterstore;
   ```

2. Paketleri kurun ve ayar dosyasını oluşturun:

   ```bash
   npm install
   ```

   ```bash
   cp .env.example .env
   ```

   `.env` içinde `DATABASE_URL` satırındaki `PAROLA` yerine kendi parolanızı yazın. Diğer ayarlar boş kalabilir. Windows'ta `cp` yerine `copy` kullanın.

3. Tabloları, örnek kataloğu ve ilk yöneticiyi oluşturun:

   ```bash
   npm run db:migrate
   ```

   ```bash
   npm run db:seed
   ```

   ```bash
   npm run admin:create -- siz@ornek.com "Ad" "Soyad"
   ```

4. Siteyi açın: <http://localhost:3000>, panel: <http://localhost:3000/yonetim>

   ```bash
   npm run dev
   ```

Üretim derlemesini yerelde denemek için `npm run build`, ardından `npm start`.

> Örnek katalogdaki fiyat, stok, yayınevi ve ISBN değerleri yer tutucudur. Canlıya geçmeden önce kendi kitaplarınızı girin; bkz. [Kitap ekleme](docs/kitap-ekleme.md).

## Belgeler

| Konu | Dosya |
| --- | --- |
| Vercel'de yayın (bilgisayara veritabanı kurmadan) | [docs/vercel.md](docs/vercel.md) |
| Kendi sunucunuza kurulum, alan adı, HTTPS, güncelleme | [docs/yayin.md](docs/yayin.md) |
| iyzico, havale, Gemini, e-posta ve satıcı bilgileri | [docs/dis-servisler.md](docs/dis-servisler.md) |
| Yedek alma ve geri yükleme | [docs/yedekleme.md](docs/yedekleme.md) |
| Panelden ve CSV ile kitap ekleme | [docs/kitap-ekleme.md](docs/kitap-ekleme.md) |
| Klasör yapısı, veritabanı, ödeme ve güvenlik kararları | [docs/mimari.md](docs/mimari.md) |

## Komutlar

| Komut | İş |
| --- | --- |
| `npm run dev` / `build` / `start` | Geliştirme, derleme, üretim sunucusu |
| `npm run lint` / `typecheck` | Kod ve tür denetimi |
| `npm test` | Birim testleri (veritabanı istemez) |
| `npm run test:integration` | Gerçek PostgreSQL üzerinde bütünleşme testleri |
| `npm run test:e2e` | Tarayıcı testleri |
| `npm run db:migrate` | Bekleyen göçleri uygular |
| `npm run db:migrate:dev -- --name <ad>` | Şema değişikliğinden yeni göç üretir |
| `npm run db:seed` | Örnek katalog (yeniden çalıştırmak kayıtları çoğaltmaz) |
| `npm run admin:create -- <e-posta> <ad> <soyad>` | Yönetici oluşturur veya var olan üyeyi yönetici yapar |
| `npm run import:books -- <dosya.csv> [kapak klasörü]` | Toplu kitap ekler |
| `npm run fakes` | Yerel sahte iyzico (4601) ve Gemini (4602) |

### Testler

Bütünleşme ve tarayıcı testleri `DATABASE_URL` (veya `TEST_DATABASE_URL`) sunucusunda adı `_test` ile biten ayrı veritabanları açar; asıl verinize dokunmaz. iyzico ve Gemini yerine `tests/support/fake-services.ts` içindeki yerel karşılıklar kullanılır, dış servise istek gitmez.

Tarayıcı testlerinden önce bir kez Chromium kurun ve üretim derlemesi alın:

```bash
npx playwright install chromium
```

```bash
npm run build
```

```bash
npm run test:e2e
```

### Kart ödemesini ve danışmanı anahtarsız denemek

`npm run fakes` komutunu ayrı bir uçbirimde çalıştırın, `.env` dosyasına şunları yazıp geliştirme sunucusunu yeniden başlatın. Bu değerler yalnızca yerel deneme içindir, gerçek ödeme alınmaz.

```ini
IYZICO_API_KEY=test-api-key
IYZICO_SECRET_KEY=test-secret-key
IYZICO_BASE_URL=http://127.0.0.1:4601
GEMINI_API_KEY=yerel-deneme
GEMINI_BASE_URL=http://127.0.0.1:4602
```
