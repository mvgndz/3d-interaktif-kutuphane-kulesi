# Vercel ile yayına alma

Bilgisayara veritabanı kurulmaz: PostgreSQL'i Neon, kapak görsellerini Vercel Blob barındırır. Kendi sunucunuza kurmak için [yayin.md](yayin.md) belgesine bakın; ikisi aynı kodu kullanır.

> **Plan seçimi.** Vercel'in ücretsiz Hobby planı yalnızca ticari olmayan kullanım içindir; siteyi denemeye ve göstermeye yeter. Gerçek satışa Pro planda geçin. Hobby'de zamanlanmış görev günde bir kez çalışır: ödenmeyen kart siparişinin stoğu 45 dakika yerine bir güne kadar beklemede kalabilir.

## 1. Projeyi içe aktarın

1. [vercel.com/new](https://vercel.com/new) adresinde GitHub hesabınızla giriş yapıp bu depoyu seçin.
2. Derleme ayarlarını değiştirmeyin; `vercel.json` hepsini belirler. **Deploy**'a basın.
3. İlk yayın `DATABASE_URL yok` iletisiyle durur. Beklenen budur, sıradaki adım bunu çözer.

## 2. Veritabanını ekleyin

1. Projede **Storage** sekmesini açın, yeni veritabanı olarak **Neon**'u seçin.
2. Bölge olarak **Frankfurt (eu-central-1)** seçin; site de Frankfurt'ta çalışır (`fra1`), sorgular uzağa gitmez.
3. Veritabanını projeye bağlayın. `DATABASE_URL` ve `DATABASE_URL_UNPOOLED` kendiliğinden tanımlanır.

## 3. Kapak deposunu ekleyin

**Storage** sekmesinden bir **Blob** deposu oluşturup projeye bağlayın. Depo herkese açık veya özel olabilir; site ikisini de kullanır. Örnek kataloğun kapakları projeyle gelir, depo yalnızca panelden yüklenen kapaklar için gerekir.

## 4. Ayarları girin

**Settings → Environment Variables** bölümünde, **Production** için:

| Değişken | Değer | Gerekli mi |
| --- | --- | --- |
| `CRON_SECRET` | En az 24 karakterlik rastgele bir metin | Evet |
| `SEED_SAMPLE_CATALOG` | `true`: 40 örnek kitap yüklenir | Denemede |
| `APP_URL` | `https://alanadiniz.com` | Alan adı bağlayınca |
| `SMTP_*`, `MAIL_FROM` | E-posta sağlayıcınızın bilgileri | Satışta |
| `IYZICO_*`, `BANK_*`, `SELLER_*`, `GEMINI_API_KEY` | [dis-servisler.md](dis-servisler.md) | İsteğe bağlı |

`APP_URL` yazılmazsa site kendi `….vercel.app` adresini kullanır ve arama motorlarına kapalı kalır. Gerçek alan adını yazdığınızda dizine açılır.

`DATABASE_POOL_MAX`, `UPLOAD_DIR` ve `TRUSTED_PROXY_COUNT` değerlerini Vercel'de tanımlamayın; varsayılanlar uygundur.

## 5. Yeniden yayınlayın

**Deployments** sekmesinde son yayının menüsünden **Redeploy**'u seçin. Derleme sırasında:

1. site derlenir,
2. bekleyen veritabanı göçleri uygulanır,
3. `SEED_SAMPLE_CATALOG=true` ise örnek katalog yüklenir (yinelemek kayıtları çoğaltmaz).

Bir adım başarısız olursa yeni sürüm yayına çıkmaz, eskisi çalışmayı sürdürür. Örnek katalog yüklendikten sonra değişkeni silebilirsiniz.

`main` dalına gönderilen her değişiklik kendiliğinden yayınlanır. Öteki dalların önizleme yayınlarında veritabanı göçleri çalışmaz.

## 6. Yöneticiyi oluşturun

Bu komut kendi bilgisayarınızda, buluttaki veritabanına bağlanarak çalışır:

1. Vercel'de **Storage → Neon** sayfasından iki bağlantı adresini kopyalayın.
2. Proje klasöründe `.env` dosyasını oluşturun:

   ```ini
   DATABASE_URL=postgresql://…-pooler…
   DATABASE_URL_UNPOOLED=postgresql://…
   ```

3. Yöneticiyi ekleyin:

   ```bash
   npm run admin:create -- siz@ornek.com "Ad" "Soyad"
   ```

Aynı `.env` ile `npm run dev` siteyi kendi bilgisayarınızda da açar.

> Bu adresler parola içerir: depoya eklemeyin, kimseyle paylaşmayın. Ayrıca **canlı veritabanıdır**; yerelde yaptığınız değişiklik yayındaki siteye yansır. Geliştirme için Neon'da ayrı bir dal (branch) açıp onun adreslerini kullanmanız önerilir.

## Pro plana geçince

`vercel.json` içindeki zamanlamayı beş dakikaya indirin; bu, ödenmeyen siparişlerin stoğunu zamanında serbest bırakır ve bildirimi kaçan ödemeleri işler:

```json
"crons": [{ "path": "/api/cron/maintenance", "schedule": "*/5 * * * *" }]
```

Hobby planında bu zamanlama yayını durdurur.

## Bilinen farklar

- Yüklenen kapak en çok 4 MB olabilir (Vercel'in istek sınırı 4,5 MB'tır).
- `docs/yedekleme.md` içindeki betikler Docker kurulumu içindir. Vercel'de yedek için Neon'un geri yükleme özelliğini kullanın.
