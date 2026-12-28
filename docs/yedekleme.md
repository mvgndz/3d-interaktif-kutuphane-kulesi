# Yedekleme ve geri yükleme

İki şey yedeklenir: veritabanı ve panelden yüklenen kapaklar. `.env` dosyasını ayrıca güvenli bir yerde (parola yöneticisi gibi) saklayın; yedeklere girmez.

## Yedek alma

```bash
./scripts/yedekle.sh
```

`yedek/` klasöründe tarihli bir `.dump` ve bir `.tar.gz` oluşur, 14 günden eskiler silinir. Her gece 03.20'de çalışması için `crontab -e`:

```cron
20 3 * * * cd /srv/masterstore && ./scripts/yedekle.sh >> yedek.log 2>&1
```

Yedekler müşteri bilgisi içerir. En az bir kopyayı başka bir sunucuda veya depolama hizmetinde şifreli olarak tutun; yalnızca aynı sunucudaki yedek disk arızasına karşı korumaz.

## Geri yükleme

Var olan veritabanının yerine yedeği koyar; başlamadan önce onay ister:

```bash
./scripts/geri-yukle.sh yedek/masterstore-20260101-032000.dump yedek/kapaklar-20260101-032000.tar.gz
```

Boş bir sunucuda önce [yayin.md](yayin.md) adımlarıyla `docker compose up -d --build` çalıştırın, sonra bu komutu verin. Geri yükleme tek işlemde yapılır: hata çıkarsa var olan veri değişmeden kalır.

Yedekten sonra yapılan ödemeler veritabanında görünmez. Geri yüklemenin ardından iyzico panelindeki işlemleri siparişlerle karşılaştırın.

Geri yüklemeyi üç ayda bir başka bir sunucuda deneyin; denenmemiş yedeğe güvenmeyin.

## Docker kullanmıyorsanız

```bash
pg_dump "$DATABASE_URL" -Fc -f masterstore.dump
```

```bash
pg_restore --clean --if-exists --no-owner --single-transaction -d "$DATABASE_URL" masterstore.dump
```

Geri yükledikten sonra `npm run db:migrate` çalıştırıp uygulamayı yeniden başlatın. Kapaklar `UPLOAD_DIR` klasöründedir.
