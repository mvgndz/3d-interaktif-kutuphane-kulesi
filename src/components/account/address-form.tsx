"use client";

import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextArea, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { PROVINCES } from "@/lib/provinces";
import { saveAddressAction } from "@/modules/account/actions";

export type AddressView = { id: string; title: string; fullName: string; phone: string; city: string; district: string; line: string; postalCode: string | null; isDefault: boolean };
type Props = { address?: AddressView; defaults?: { fullName: string; phone: string }; onSaved?: (id: string) => void; onCancel?: () => void };

export function AddressForm({ address, defaults, onSaved, onCancel }: Props) {
  return (
    <ActionForm<string> action={saveAddressAction} resetOnSuccess={!address} onSuccess={(state) => state.data && onSaved?.(state.data)} className="space-y-5">
      {(state) => (
        <>
          {!state.ok && <FormMessage state={state} />}
          {address && <input type="hidden" name="addressId" value={address.id} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Adres başlığı" name="title" placeholder="Ev, iş…" maxLength={40} defaultValue={address?.title} error={state.fieldErrors?.title} />
            <TextField label="Ad soyad" name="fullName" autoComplete="name" maxLength={100} defaultValue={address?.fullName ?? defaults?.fullName} error={state.fieldErrors?.fullName} />
            <TextField label="Telefon" name="phone" type="tel" autoComplete="tel-national" placeholder="05xx xxx xx xx" defaultValue={address?.phone ?? defaults?.phone} error={state.fieldErrors?.phone} />
            <TextField label="Posta kodu" name="postalCode" inputMode="numeric" autoComplete="postal-code" maxLength={5} required={false} defaultValue={address?.postalCode ?? ""} error={state.fieldErrors?.postalCode} />
            <SelectField label="İl" name="city" autoComplete="address-level1" defaultValue={address?.city ?? ""} error={state.fieldErrors?.city}>
              <option value="" disabled>İl seçin</option>
              {PROVINCES.map((city) => <option key={city}>{city}</option>)}
            </SelectField>
            <TextField label="İlçe" name="district" autoComplete="address-level2" maxLength={60} defaultValue={address?.district} error={state.fieldErrors?.district} />
          </div>
          <TextArea label="Açık adres" name="line" rows={3} autoComplete="street-address" maxLength={400} placeholder="Mahalle, sokak, bina ve daire numarası" defaultValue={address?.line} error={state.fieldErrors?.line} />
          <CheckboxField name="isDefault" label="Varsayılan adresim olsun" defaultChecked={address?.isDefault} />
          <div className="flex gap-3">
            <SubmitButton pendingLabel="Kaydediliyor">Adresi kaydet</SubmitButton>
            {onCancel && <Button variant="quiet" onClick={onCancel}>Vazgeç</Button>}
          </div>
        </>
      )}
    </ActionForm>
  );
}
