"use client";

import { Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { formatPhone } from "@/lib/validation";
import { deleteAddressAction } from "@/modules/account/actions";
import { AddressForm, type AddressView } from "./address-form";

function AddressCard({ address, onEdit }: { address: AddressView; onEdit: () => void }) {
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  const remove = () => {
    if (!window.confirm(`“${address.title}” adresi silinsin mi?`)) return;
    startTransition(async () => {
      const result = await deleteAddressAction(address.id);
      toast({ tone: result.ok ? "success" : "danger", message: result.message ?? "Adres silinemedi." });
    });
  };
  return (
    <div className="flex h-full flex-col rounded-card border border-line bg-surface p-5">
      <p className="flex items-center gap-2 font-serif text-lg font-semibold">{address.title}{address.isDefault && <Badge>Varsayılan</Badge>}</p>
      <address className="mt-2 grow leading-relaxed not-italic">
        {address.fullName}<br />{address.line}<br />{address.district} / {address.city} {address.postalCode}<br /><span className="text-muted">{formatPhone(address.phone)}</span>
      </address>
      <div className="mt-4 flex gap-2">
        <Button variant="outline" size="sm" onClick={onEdit} aria-label={`${address.title} adresini düzenle`}>Düzenle</Button>
        <Button variant="quiet" size="sm" onClick={remove} disabled={isPending} aria-label={`${address.title} adresini sil`}>Sil</Button>
      </div>
    </div>
  );
}

export function AddressBook({ addresses, defaults }: { addresses: AddressView[]; defaults: { fullName: string; phone: string } }) {
  const [editing, setEditing] = useState<string | "new" | null>(addresses.length === 0 ? "new" : null);
  const current = addresses.find((address) => address.id === editing);
  if (editing === "new" || current) {
    return (
      <section aria-labelledby="adres-formu" className="max-w-2xl">
        <h2 id="adres-formu" className="mb-5 text-2xl">{current ? "Adresi düzenleyin" : "Yeni adres"}</h2>
        <AddressForm key={editing} address={current} defaults={defaults} onSaved={() => setEditing(null)} onCancel={addresses.length > 0 ? () => setEditing(null) : undefined} />
      </section>
    );
  }
  return (
    <>
      <ul className="grid gap-5 sm:grid-cols-2">{addresses.map((address) => <li key={address.id}><AddressCard address={address} onEdit={() => setEditing(address.id)} /></li>)}</ul>
      <Button className="mt-6" onClick={() => setEditing("new")}><Plus aria-hidden className="size-5" />Yeni adres ekle</Button>
    </>
  );
}
