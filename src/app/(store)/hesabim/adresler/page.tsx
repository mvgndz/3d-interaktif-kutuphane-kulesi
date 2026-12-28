import type { Metadata } from "next";
import { AddressBook } from "@/components/account/address-book";
import { listAddresses } from "@/modules/account/service";
import { requireUser } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Adreslerim" };

export default async function AddressesPage() {
  const user = await requireUser();
  const addresses = await listAddresses(user.id);
  return (
    <>
      <h1 className="mb-8 text-4xl">Adreslerim</h1>
      <AddressBook
        addresses={addresses.map(({ id, title, fullName, phone, city, district, line, postalCode, isDefault }) => ({ id, title, fullName, phone, city, district, line, postalCode, isDefault }))}
        defaults={{ fullName: `${user.firstName} ${user.lastName}`, phone: user.phone ?? "" }}
      />
    </>
  );
}
