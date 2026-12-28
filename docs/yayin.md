# Yayına alma

Docker kurulumu tek bir sunucuda PostgreSQL, uygulama, zamanlanmış görev ve otomatik HTTPS (Caddy) çalıştırır.

## 1. Sunucu ve alan adı

- En az 2 GB bellekli bir Linux sunucu ve [Docker Engine + Compose](https://docs.docker.com/engine/install/).
- Güvenlik duvarında yalnızca 22, 80 ve 443 açık olsun. PostgreSQL dışarıya açılmaz.
- `masterstore.cc` DNS kayıtları:

  | Tür | Ad | Değer |
  | --- | --- | --- |
  | A | `@` | Sunucunun IPv4 adresi |
  | A | `www` | Sunucunun IPv4 adresi |
  | AAAA | `@`, `www` | Varsa IPv6 adresi; yoksa bu kaydı eklemeyin |

Alan adı Cloudflare üzerindeyse ilk kurulumda vekili kapatın ("DNS only"). Vekil açılacaksa Caddyfile'daki ziyaretçi adresi satırı Cloudflare'e göre uyarlanmalıdır; yoksa bütün ziyaretçiler aynı hız sınırını paylaşır.

## 2. Ayarlar

Projeyi sunucuya kopyalayın, klasörde:

```bash
cp .env.example .env
```

```bash
chmod 600 .env
```

`.env` içinde en az şunları doldurun:

| Değişken | Değer |
| --- | --- |
| `APP_URL` | `https://masterstore.cc` |
| `SITE_DOMAIN` | `masterstore.cc` |
| `POSTGRES_PASSWORD` | `openssl rand -hex 24` çıktısı |
| `CRON_SECRET` | `openssl rand -hex 32` çıktısı |
| `SMTP_*`, `MAIL_FROM` | E-posta sağlayıcınızın bilgileri |
| `SELLER_*` | Sözleşmelerde görünecek satıcı bilgileri |
| `IYZICO_*` ve/veya `BANK_*` | En az bir ödeme yöntemi |

`DATABASE_URL` satırı Docker kurulumunda kullanılmaz. Anahtarların nereden alınacağı: [dis-servisler.md](dis-servisler.md).

## 3. Başlatma

```bash
docker compose up -d --build
```

Sırasıyla veritabanı açılır, göçler uygulanır, uygulama başlar, Caddy sertifikayı Let's Encrypt'ten alır. `docker compose ps` çıktısında `app` ve `db` "healthy" görünmelidir.

İlk yöneticiyi oluşturun (parola ekranda görünmeden sorulur):

```bash
docker compose run --rm migrate npm run admin:create -- siz@masterstore.cc "Ad" "Soyad"
```

Örnek katalogla denemek isterseniz (canlı satış için önerilmez):

```bash
docker compose run --rm -e SEED_SAMPLE_CATALOG=true migrate npm run db:seed
```

## 4. Açılış denetimi

- `https://masterstore.cc/api/health` → `{"status":"ok"}`
- `http://` ve `www.` adresleri `https://masterstore.cc` adresine yönleniyor.
- Kayıt olunca doğrulama e-postası geliyor.
- iyzico deneme anahtarlarıyla bir sipariş uçtan uca tamamlanıyor; ardından canlı anahtarlarla düşük tutarlı gerçek bir ödeme ve iade deneniyor.
- "Bilgi" sayfalarındaki satıcı bilgileri dolu. Sözleşme, KVKK ve iade metinleri başlangıç taslağıdır; yayından önce hukuk danışmanınıza inceletin.
- Örnek kitaplar kaldırıldı veya kendi bilgilerinizle değiştirildi.
- Yedekleme zamanlandı: [yedekleme.md](yedekleme.md).

## Güncelleme

Önce [yedek alın](yedekleme.md), yeni dosyaları kopyalayın, sonra:

```bash
docker compose up -d --build
```

Göçler uygulama açılmadan önce kendiliğinden uygulanır. Uygulama birkaç saniye kapalı kalır. Şema değişikliği içeren bir sürümden geri dönmek için eski dosyalarla birlikte güncelleme öncesi yedeği de yükleyin.

## İzleme

```bash
docker compose logs -f app
```

Günlük satırları JSON biçimindedir; parola, anahtar ve jeton alanları gizlenir. `ERROR_WEBHOOK_URL` tanımlanırsa yakalanmamış sunucu hataları o adrese de gönderilir. Dışarıdan izleme için `/api/health` adresini kullanın; veritabanına ulaşılamazsa 503 döner.

## Docker kullanmadan

1. `npm ci`, `npm run build`, `npm run db:migrate`.
2. `npm start` komutunu systemd gibi bir hizmet yöneticisiyle sürekli çalıştırın. Ortam değişkenleri `.env` dosyasından okunur.
3. Önüne HTTPS sonlandıran Nginx veya Caddy koyun. Vekil `Host` başlığını korumalı, `X-Forwarded-For` değerini gerçek ziyaretçi adresiyle ezmelidir.
4. Zamanlanmış görevi cron'a ekleyin. Bu görev çalışmazsa ödenmeyen siparişlerin stoğu serbest kalmaz ve bildirimi kaçan ödemeler işlenmez:

   ```cron
   */5 * * * * curl -fsS -X POST -H "Authorization: Bearer CRON_SECRET_DEĞERİ" http://127.0.0.1:3000/api/cron/maintenance >/dev/null
   ```

## Birden çok uygulama kopyası

Oturum, sepet, hız sınırı ve ödeme durumu veritabanındadır; birden çok kopya çalışabilir. İki şey kopyaya özeldir: yüklenen kapaklar (ortak bir disk bağlayın) ve katalog önbelleği (bir kopyada yapılan değişiklik diğerlerinde en geç 5 dakikada görünür).
