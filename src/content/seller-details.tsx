import type { Seller } from "./seller";

export function SellerDetails({ seller }: { seller: Seller }) {
  return (
    <ul>
      <li>Unvan: {seller.name}</li>
      <li>Adres: {seller.address}</li>
      <li>Telefon: {seller.phone}</li>
      <li>E-posta: {seller.email}</li>
      <li>Vergi dairesi ve numarası: {seller.taxInfo}</li>
      <li>MERSİS numarası: {seller.mersis}</li>
    </ul>
  );
}
