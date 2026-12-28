# Dış servis ayarları

Bütün anahtarlar `.env` dosyasına yazılır ve yalnızca sunucuda okunur. Değişiklikten sonra uygulamayı yeniden başlatın (`docker compose up -d`). Boş bırakılan servis kapalıdır; site bunu gizlemez, ilgili seçeneği göstermez veya açıkça belirtir.

> Bu proje iyzico, Gemini ve SMTP'nin **gerçek** servisleriyle denenmemiştir, çünkü geliştirme sırasında anahtar yoktu. Otomatik testler bu servislerin yerel karşılıklarını kullanır. Canlıya geçmeden aşağıdaki deneme adımlarını uygulayın.

## iyzico (kart ödemesi)

1. [sandbox-merchant.iyzipay.com](https://sandbox-merchant.iyzipay.com) adresinde deneme hesabı açın; panelin ayarlar bölümünden API anahtarını ve güvenlik anahtarını alın.
2. `.env`:

   ```ini
   IYZICO_API_KEY=sandbox-...
   IYZICO_SECRET_KEY=sandbox-...
   IYZICO_BASE_URL=https://sandbox-api.iyzipay.com
   ```

3. iyzico panelinde bildirim (webhook) adresini tanımlayın: `https://masterstore.cc/api/payments/iyzico/webhook`
4. iyzico'nun yayımladığı deneme kartlarıyla başarılı, bakiyesi yetersiz ve 3D doğrulaması başarısız birer ödeme yapın; panelden kısmi ve tam iade deneyin.
5. Canlı hesap onaylanınca canlı anahtarları yazın ve `IYZICO_BASE_URL=https://api.iyzipay.com` yapın.

Kart bilgisi MasterStore'a hiç gelmez; ödeme iyzico'nun sayfasında yapılır. Sipariş, tarayıcının veya bildirimin söylediğine göre değil, sonuç sunucudan iyzico'ya sorulup tutar, para birimi, sipariş numarası ve imza doğrulandıktan sonra ödenmiş sayılır. Bildirim hiç gelmese bile zamanlanmış görev sonucu iyzico'dan sorar.

Bildirimin `X-IYZ-SIGNATURE-V3` imzası varsa denetlenir, uymuyorsa istek 401 ile reddedilir. Denemede günlüklerde sürekli 401 görürseniz iyzico panelindeki bildirim sürümünü ve gizli anahtarı kontrol edin; bu sırada ödemeler yine işlenir.

## Havale / EFT

`BANK_NAME`, `BANK_ACCOUNT_HOLDER` ve `BANK_IBAN` doldurulunca ödeme sayfasında görünür. Sipariş 3 gün ayrılır. Para hesabınıza geçince panelde siparişi açıp **Havale geldi, ödemeyi onayla** düğmesine basın.

## Google Gemini (kitap danışmanı)

1. [aistudio.google.com/apikey](https://aistudio.google.com/apikey) adresinden anahtar oluşturun ve `GEMINI_API_KEY` satırına yazın.
2. `GEMINI_MODEL` varsayılanı düşük maliyetli bir modeldir. Google model adlarını zamanla değiştirir; danışman sürekli hata veriyorsa güncel adı Google AI belgelerinden alın.
3. Deneme: "200 TL altı polisiye öner" yazın. Yanıtla birlikte kitap kartları gelmeli; panelde **Danışman kullanımı** sayfasında token sayısı artmalıdır.

Harcamayı sınırlayan önlemler: tam katalog gönderilmez (istek başına en fazla 8 aday kitap), kısa sistem yönergesi, son 4 mesajla sınırlı geçmiş, en fazla 700 çıktı tokenı, 30 dakikalık yanıt önbelleği, kargo ve iade gibi sorulara modelsiz yanıt, kişi başı ve site geneli günlük sınır (`CHAT_*`). Google Cloud tarafında ayrıca bütçe uyarısı tanımlayın.

Modelin yazdığı fiyatlar denetlenir; kitap kartındaki ad, fiyat ve stok her zaman veritabanından gelir. Anahtar yoksa, kota dolarsa veya servis yanıt vermezse danışman katalog aramasına döner ve bunu okura söyler.

## E-posta (SMTP)

Herhangi bir SMTP sağlayıcısı kullanılabilir. 465 numaralı kapıda TLS, 587'de STARTTLS kullanılır. `MAIL_FROM` adresinin alan adında sağlayıcınızın verdiği SPF ve DKIM kayıtlarını, ayrıca bir DMARC kaydını tanımlayın; yoksa iletiler istenmeyen posta klasörüne düşer.

SMTP tanımlı değilken site çalışır, ancak e-posta doğrulama, parola sıfırlama ve sipariş bildirimi gönderilemez.

## Hata uyarısı

`ERROR_WEBHOOK_URL` alanına Slack veya Discord "incoming webhook" adresi yazabilirsiniz. Dakikada en fazla bir uyarı gönderilir; ayrıntının tamamı günlüktedir.
