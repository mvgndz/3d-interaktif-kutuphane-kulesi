import Link from "next/link";
import { isBankTransferConfigured, isIyzicoConfigured } from "@/lib/env";
import { formatPrice } from "@/lib/money";
import { CARRIERS } from "@/modules/shipping/carriers";
import { getShippingPolicy } from "@/modules/shipping/rates";
import { SellerDetails } from "./seller-details";
import { getSeller } from "./seller";

export function About() {
  return (
    <>
      <p>MasterStore, kitap seçmeyi kolaylaştırmak için kurulmuş bir çevrim içi kitapçı. Kataloğumuz Türk ve dünya edebiyatından felsefeye, polisiyeden çocuk kitaplarına uzanıyor.</p>
      <h2>Kitap danışmanı</h2>
      <p>Ne okuyacağınıza karar veremediğinizde danışmana yazabilirsiniz. Yapay zekâ destekli danışman yalnızca katalogdaki kitaplardan önerir; fiyat ve stok bilgisini veritabanımızdan alır.</p>
      <h2>Bize ulaşın</h2>
      <p>Sorunuz varsa <Link href="/bilgi/iletisim">iletişim sayfasından</Link> bize yazın.</p>
    </>
  );
}

export function Contact() {
  const seller = getSeller();
  return (
    <>
      <p>Siparişinizle ilgili yazarken sipariş numaranızı eklerseniz daha hızlı yardımcı oluruz.</p>
      <SellerDetails seller={seller} />
      <h2>Yazmadan önce</h2>
      <p>Siparişinizin durumunu <Link href="/hesabim/siparisler">Siparişlerim</Link> sayfasında görebilirsiniz. Sık gelen soruların yanıtları <Link href="/bilgi/sss">burada</Link>.</p>
    </>
  );
}

export function Faq() {
  const methods = [isIyzicoConfigured() && "banka veya kredi kartı (tek çekim)", isBankTransferConfigured() && "havale/EFT"].filter(Boolean);
  return (
    <>
      <h2>Sipariş vermek için üye olmam gerekir mi?</h2>
      <p>Sepetinizi üye olmadan doldurabilirsiniz. Siparişi tamamlarken hesap açmanızı isteriz; böylece kargoyu izleyebilir ve iade talebi oluşturabilirsiniz.</p>
      <h2>Nasıl ödeyebilirim?</h2>
      <p>{methods.length > 0 ? `Şu yöntemler açık: ${methods.join(" ve ")}.` : "Şu anda açık bir ödeme yöntemi yok."} Kart ödemesi iyzico’nun sayfasında yapılır; kart bilgileriniz bize ulaşmaz.</p>
      <h2>Ödeme yarıda kalırsa ne olur?</h2>
      <p>Kitapları kart ödemesi için 45 dakika, havale için 3 gün ayırırız. Bu sürede sipariş sayfasından yeniden deneyebilirsiniz. Süre dolunca sipariş kendiliğinden iptal olur.</p>
      <h2>Siparişimi iptal edebilir miyim?</h2>
      <p>Ödemesi yapılmamış siparişi sipariş sayfasından iptal edebilirsiniz. Ödenmiş siparişler için bize yazın.</p>
      <h2>Kitap danışmanı kişisel bilgilerimi saklar mı?</h2>
      <p>Mesajlarınız yanıt üretmek için Google Gemini hizmetine iletilir, sunucularımızda saklanmaz. Danışmana kişisel bilgi yazmayın.</p>
      <h2>Parolamı unuttum</h2>
      <p><Link href="/sifremi-unuttum">Bu sayfadan</Link> sıfırlama bağlantısı isteyebilirsiniz.</p>
    </>
  );
}

export function Shipping() {
  const { fee, freeThreshold } = getShippingPolicy();
  return (
    <>
      <p>Kargo ücreti {formatPrice(fee)}. {formatPrice(freeThreshold)} ve üzeri siparişlerde kargo ücretsizdir. Sınır, indirimler düşüldükten sonraki tutara göre hesaplanır.</p>
      <h2>Kargoya veriliş</h2>
      <p>Siparişinizi ödemesi onaylandıktan sonra hazırlarız. Kargoya verdiğimizde takip numarasını e-postayla gönderir ve sipariş sayfanıza ekleriz. Yasal teslim süresi en fazla 30 gündür.</p>
      <h2>Kargo firmaları</h2>
      <p>{Object.values(CARRIERS).map((carrier) => carrier.label).join(", ")}.</p>
      <h2>Hasarlı paket</h2>
      <p>Paket hasarlıysa kargo görevlisine tutanak tutturun ve bize fotoğraflarıyla yazın.</p>
    </>
  );
}

export function Returns() {
  return (
    <>
      <p>Kitabı teslim aldığınız günden itibaren 14 gün içinde gerekçe göstermeden iade edebilirsiniz.</p>
      <h2>İade adımları</h2>
      <ul>
        <li>Sipariş numaranızla <Link href="/bilgi/iletisim">bize yazın</Link> ve iade etmek istediğiniz kitapları belirtin.</li>
        <li>Size ileteceğimiz adrese kitabı 10 gün içinde gönderin.</li>
        <li>Kitap yeniden satılabilir durumda olmalı: yıpranmamış, işaretlenmemiş ve ambalajı korunmuş.</li>
      </ul>
      <h2>Ücret iadesi</h2>
      <p>İade talebinizin bize ulaşmasından itibaren 14 gün içinde ödemenizi aynı yöntemle geri göndeririz. Karta yapılan iadenin hesabınıza yansıması bankanıza göre değişir.</p>
      <h2>Hatalı veya yanlış kitap</h2>
      <p>Baskı hatası olan veya yanlış gönderilen kitaplarda kargo ücretini biz karşılarız.</p>
    </>
  );
}
