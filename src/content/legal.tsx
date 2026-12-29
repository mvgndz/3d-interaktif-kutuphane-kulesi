import Link from "next/link";
import { formatPrice } from "@/lib/money";
import { getShippingPolicy } from "@/modules/shipping/rates";
import { SellerDetails } from "./seller-details";
import { getSeller } from "./seller";

export function DistanceSalesContract() {
  const seller = getSeller();
  return (
    <>
      <h2>1. Taraflar</h2>
      <p>Bu sözleşme, aşağıda bilgileri bulunan satıcı ile {seller.site} üzerinden sipariş veren alıcı arasında, 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uyarınca kurulur.</p>
      <SellerDetails seller={seller} />
      <p>Alıcının adı, teslimat adresi, telefonu ve e-postası sipariş kaydında yer alan bilgilerdir.</p>
      <h2>2. Konu</h2>
      <p>Sözleşmenin konusu, alıcının elektronik ortamda sipariş verdiği kitapların satışı ve teslimidir. Kitapların adı, adedi, vergiler dâhil birim fiyatı, kargo ücreti ve toplam tutar sipariş özetinde ve onay e-postasında gösterilir.</p>
      <h2>3. Ödeme ve teslimat</h2>
      <p>Ödeme, siparişte seçilen yöntemle peşin yapılır. Ödemesi süresi içinde tamamlanmayan sipariş iptal edilmiş sayılır. Ürün, ödemenin onaylanmasından sonra en geç 30 gün içinde alıcının gösterdiği adrese teslim edilir.</p>
      <h2>4. Cayma hakkı</h2>
      <p>Alıcı, ürünü teslim aldığı tarihten itibaren 14 gün içinde gerekçe göstermeden ve cezai şart ödemeden cayabilir. Bildirim {seller.email} adresine yapılır. Alıcı, bildirimden sonra 10 gün içinde ürünü geri gönderir. Satıcı, bildirimin kendisine ulaşmasından itibaren 14 gün içinde bedeli aynı ödeme aracıyla iade eder.</p>
      <h2>5. Cayma hakkının kullanılamayacağı durumlar</h2>
      <p>Alıcının isteğiyle kişiselleştirilen ürünlerde ve elektronik ortamda anında teslim edilen dijital içeriklerde cayma hakkı kullanılamaz.</p>
      <h2>6. Satıcının yükümlülükleri</h2>
      <p>Satıcı ürünü eksiksiz ve ayıpsız teslim eder. Ürünün tedarikinin imkânsızlaşması hâlinde alıcıyı 3 gün içinde bilgilendirir ve tahsil ettiği bedeli 14 gün içinde iade eder.</p>
      <h2>7. Uyuşmazlıkların çözümü</h2>
      <p>Uyuşmazlıklarda, Ticaret Bakanlığının her yıl belirlediği parasal sınırlar içinde alıcının yerleşim yerindeki tüketici hakem heyetleri, bu sınırların üzerinde tüketici mahkemeleri yetkilidir.</p>
      <h2>8. Yürürlük</h2>
      <p>Alıcı, siparişi tamamlarken bu sözleşmeyi ve <Link href="/bilgi/on-bilgilendirme">ön bilgilendirme formunu</Link> okuyup onayladığını beyan eder. Onayın tarihi ve saati sipariş kaydında saklanır.</p>
    </>
  );
}

export function PreInformation() {
  const seller = getSeller();
  const { fee, freeThreshold } = getShippingPolicy();
  return (
    <>
      <h2>Satıcı bilgileri</h2>
      <SellerDetails seller={seller} />
      <h2>Ürün ve fiyat</h2>
      <p>Kitabın temel nitelikleri ürün sayfasında, vergiler dâhil toplam fiyatı sipariş özetinde yer alır. Kargo ücreti {formatPrice(fee)}; indirim sonrası {formatPrice(freeThreshold)} ve üzeri siparişlerde kargo ücretsizdir.</p>
      <h2>Ödeme ve teslimat</h2>
      <p>Ödeme, siparişte seçtiğiniz yöntemle yapılır. Kart bilgileriniz ödeme kuruluşunun sayfasında alınır, tarafımıza iletilmez. Teslimat, ödeme onayından sonra en geç 30 gün içinde kargoyla yapılır.</p>
      <h2>Cayma hakkı</h2>
      <p>Teslimden itibaren 14 gün içinde gerekçe göstermeden cayabilirsiniz. Bildiriminizi {seller.email} adresine göndermeniz yeterlidir. Ayrıntılar <Link href="/bilgi/iade-kosullari">iade koşulları</Link> sayfasındadır.</p>
      <h2>Şikâyet ve başvuru</h2>
      <p>Şikâyetlerinizi yukarıdaki iletişim bilgilerinden bize, parasal sınırlar içinde tüketici hakem heyetlerine ve tüketici mahkemelerine iletebilirsiniz.</p>
    </>
  );
}

export function PersonalData() {
  const seller = getSeller();
  return (
    <>
      <p>6698 sayılı Kişisel Verilerin Korunması Kanunu uyarınca veri sorumlusu {seller.name} olarak kişisel verilerinizi nasıl işlediğimizi açıklarız.</p>
      <h2>İşlediğimiz veriler ve amaçları</h2>
      <ul>
        <li>Ad, soyad, e-posta, telefon: üyelik, iletişim ve sipariş bilgilendirmesi.</li>
        <li>Teslimat adresi ve sipariş geçmişi: teslimat, iade, muhasebe ve yasal kayıtlar.</li>
        <li>Oturum, IP adresi ve işlem kayıtları: güvenlik ve kötüye kullanımın önlenmesi.</li>
        <li>Bülten için e-posta: yalnızca açık rızanızla.</li>
      </ul>
      <h2>Hukuki dayanak</h2>
      <p>Verileriniz Kanunun 5. maddesindeki sözleşmenin kurulması ve ifası, hukuki yükümlülük, meşru menfaat ve bülten için açık rıza sebeplerine dayanarak elektronik ortamda toplanır.</p>
      <h2>Aktarım</h2>
      <p>Teslimat için kargo firmasına, ödeme için iyzico’ya, e-posta gönderimi için hizmet sağlayıcıya ve yasal istek hâlinde yetkili kurumlara gerekli olduğu kadar veri aktarılır. Kitap danışmanına yazdığınız mesajlar yanıt üretilmesi için yurt dışındaki Google Gemini hizmetine iletilir; mesajla birlikte kimlik veya hesap bilginiz gönderilmez.</p>
      <h2>Saklama süresi</h2>
      <p>Sipariş ve fatura kayıtları ilgili mevzuattaki süreler boyunca, hesap bilgileri hesabınız açık olduğu sürece saklanır.</p>
      <h2>Haklarınız</h2>
      <p>Kanunun 11. maddesi uyarınca verilerinize erişme, düzeltilmesini veya silinmesini isteme ve işlenmesine itiraz etme haklarına sahipsiniz. Başvurunuzu {seller.email} adresine veya {seller.address} adresine yapabilirsiniz; en geç 30 gün içinde yanıtlarız.</p>
    </>
  );
}

export function Privacy() {
  return (
    <>
      <p>Bu sitede reklam veya izleme çerezi kullanılmaz. Yalnızca sitenin çalışması için zorunlu olanlar vardır; bu nedenle çerez izni istemeyiz.</p>
      <h2>Zorunlu çerezler</h2>
      <ul>
        <li>ms_oturum: giriş yaptığınızda oturumunuzu 30 gün açık tutar.</li>
        <li>ms_sepet: üye olmadan doldurduğunuz sepeti 60 gün hatırlar.</li>
        <li>ms_vitrin: ana sayfanın 3D kule mi klasik vitrin mi açılacağını hatırlar; seçtiğinizde 1 yıl, cihazınız 3D gösteremediğinde 1 gün.</li>
        <li>ms_pasaport ve ms_kule_ses (tarayıcı deposu): 3D kuledeki mühürlerinizi ve ses tercihinizi hatırlar; yalnızca cihazınızda durur, bize gönderilmez.</li>
      </ul>
      <p>Kitap danışmanıyla sohbetiniz yalnızca tarayıcı sekmenizde tutulur ve sekmeyi kapatınca silinir.</p>
      <h2>Ödeme güvenliği</h2>
      <p>Kart bilgileriniz iyzico’nun sayfasında girilir. Kart numarasının tamamını görmeyiz ve saklamayız.</p>
      <h2>Kişisel veriler</h2>
      <p>Ayrıntılı bilgi <Link href="/bilgi/kvkk">KVKK aydınlatma metninde</Link> yer alır.</p>
    </>
  );
}
