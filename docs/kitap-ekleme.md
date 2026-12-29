# Kitap ekleme

## Panelden

**Kitaplar → Kitap ekle.** Yazar, kategori ve yayınevi önce kendi sayfalarında oluşturulur. Kapak JPEG, PNG veya WebP, en az 300×450 piksel, en fazla 4 MB ve yaklaşık 2:3 oranında olmalıdır. Kapaksız kitap için rengi seçilebilen yazılı kapak çizilir.

Siparişi olan kitap silinmez, satıştan kaldırılır; geçmiş siparişler bozulmaz. Stok yalnızca **Stok** işlemiyle değişir ve her hareket kaydedilir.

## CSV ile toplu

[ornek-kitaplar.csv](ornek-kitaplar.csv) dosyasını tablo programında açıp doldurun, UTF-8 CSV olarak kaydedin (ayraç `;` veya `,`).

| Sütun | Açıklama |
| --- | --- |
| `baslik`, `aciklama`, `yazarlar`, `kategoriler`, `yayinevi`, `fiyat`, `stok` | Zorunlu. Birden çok yazar veya kategori `\|` ile ayrılır |
| `isbn` | 13 haneli ISBN. Aynı ISBN'li kitap ikinci kez eklenmez |
| `fiyat`, `liste_fiyati` | TL, örneğin `189,90`. Liste fiyatı, indirimden önceki fiyattır |
| `cilt` | `karton` veya `ciltli` |
| `satista`, `one_cikan` | `evet` / `hayır` |
| `kapak` | Kapak klasöründeki dosya adı |
| `alt_baslik`, `dil`, `cevirmen`, `sayfa`, `yil` | İsteğe bağlı |

```bash
npm run import:books -- kitaplar.csv kapaklar/
```

Docker kurulumunda dosyaları `veri/` klasörüne koyun:

```bash
docker compose run --rm -v "$PWD/veri:/veri:ro" migrate npm run import:books -- /veri/kitaplar.csv /veri/kapaklar
```

Önce bütün satırlar denetlenir; hatalı satır varsa hiçbiri eklenmez ve hatalar kayıt numarasıyla yazılır. Eksik yazar, kategori ve yayınevi kendiliğinden oluşturulur. Yeni kitaplar listelerde en geç 5 dakikada görünür.
