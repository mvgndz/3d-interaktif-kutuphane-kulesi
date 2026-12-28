"use client";

import { CreditCard, Landmark, LockKeyhole, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AddressForm, type AddressView } from "@/components/account/address-form";
import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextArea } from "@/components/ui/field";
import { Alert } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatPhone } from "@/lib/validation";
import { placeOrderAction } from "@/modules/orders/actions";

const FORM_ID = "siparis-formu";
type Method = "CARD" | "BANK_TRANSFER";
type Props = { addresses: AddressView[]; defaults: { fullName: string; phone: string }; methods: Method[]; isSandbox: boolean; idempotencyKey: string; totals: ReactNode };

const METHOD_TEXT: Record<Method, { title: string; detail: string; icon: typeof CreditCard }> = {
  CARD: { title: "Banka veya kredi kartı", detail: "iyzico’nun güvenli sayfasında 3D Secure ile ödersiniz. Kart bilgileriniz bize ulaşmaz.", icon: CreditCard },
  BANK_TRANSFER: { title: "Havale / EFT", detail: "Hesap bilgilerini siparişten sonra gösteririz. Ödeme 3 gün içinde gelmezse sipariş iptal olur.", icon: Landmark },
};

const optionClass = "flex cursor-pointer gap-4 rounded-card border border-line-strong/50 bg-surface p-4 hover:border-ink/60 has-checked:border-brand has-checked:bg-[#fdf3e2] has-checked:outline has-checked:outline-brand has-focus-visible:outline-3";

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`adim-${number}`} className="lg:col-start-1">
      <h2 id={`adim-${number}`} className="mb-5 text-2xl">{number}. {title}</h2>
      {children}
    </section>
  );
}

/** Adres formu ayrı bir formdur; bu adımdaki seçim sipariş formuna `form` özniteliğiyle bağlanır. */
function AddressStep({ addresses, defaults }: Pick<Props, "addresses" | "defaults">) {
  const [selected, setSelected] = useState(addresses[0]?.id ?? "");
  const [isAdding, setAdding] = useState(addresses.length === 0);
  const saved = (id: string) => {
    setSelected(id);
    setAdding(false);
  };
  return (
    <Step number={1} title="Teslimat adresi">
      {addresses.length > 0 && (
        <div role="radiogroup" aria-label="Teslimat adresi" className="grid gap-3 sm:grid-cols-2">
          {addresses.map((address) => (
            <label key={address.id} className={optionClass}>
              <input type="radio" form={FORM_ID} name="addressId" value={address.id} checked={selected === address.id} onChange={() => setSelected(address.id)} className="mt-1 size-5 shrink-0 accent-brand" />
              <span className="min-w-0 leading-relaxed"><b>{address.title}</b><br />{address.fullName}, {formatPhone(address.phone)}<br /><span className="text-muted">{address.line}, {address.district} / {address.city}</span></span>
            </label>
          ))}
        </div>
      )}
      {isAdding ? (
        <div className="mt-5 rounded-card border border-line p-5 first:mt-0">
          <AddressForm defaults={defaults} onSaved={saved} onCancel={addresses.length > 0 ? () => setAdding(false) : undefined} />
        </div>
      ) : (
        <Button variant="quiet" className="mt-4 -ml-3" onClick={() => setAdding(true)}><Plus aria-hidden className="size-5" />Başka adres ekle</Button>
      )}
    </Step>
  );
}

function PaymentStep({ methods, method, onChange, isSandbox, noteError }: Pick<Props, "methods" | "isSandbox"> & { method?: Method; onChange: (method: Method) => void; noteError?: string }) {
  return (
    <Step number={2} title="Ödeme yöntemi">
      {methods.length === 0 && <Alert tone="warning" title="Ödeme şu anda alınamıyor">Mağazada henüz bir ödeme yöntemi açık değil. Sepetiniz saklanır; lütfen daha sonra yeniden deneyin.</Alert>}
      <div role="radiogroup" aria-label="Ödeme yöntemi" className="grid gap-3">
        {methods.map((value) => {
          const { title, detail, icon: Icon } = METHOD_TEXT[value];
          return (
            <label key={value} className={optionClass}>
              <input type="radio" name="paymentMethod" value={value} checked={method === value} onChange={() => onChange(value)} className="mt-1 size-5 shrink-0 accent-brand" />
              <span className="grow"><b>{title}</b><br /><span className="text-[0.95rem] text-muted">{detail}</span></span>
              <Icon aria-hidden className="size-6 shrink-0 text-brand" />
            </label>
          );
        })}
      </div>
      {isSandbox && method === "CARD" && <Alert tone="warning" className="mt-4" title="Test ödemesi">Gerçek tahsilat yapılmaz. Yalnızca iyzico’nun test kartları çalışır.</Alert>}
      <TextArea label="Sipariş notu" name="note" rows={2} maxLength={300} required={false} className="mt-6" error={noteError} />
    </Step>
  );
}

const TermsLabel = (
  <>
    <Link href="/bilgi/on-bilgilendirme" target="_blank" className="link">Ön bilgilendirme formunu</Link> ve{" "}
    <Link href="/bilgi/mesafeli-satis-sozlesmesi" target="_blank" className="link">mesafeli satış sözleşmesini</Link> okudum, onaylıyorum.
  </>
);

export function CheckoutForm({ addresses, defaults, methods, isSandbox, idempotencyKey, totals }: Props) {
  // Anahtar sayfa boyunca sabittir: çift gönderim aynı siparişi döndürür.
  const [key] = useState(idempotencyKey);
  const [method, setMethod] = useState<Method | undefined>(methods[0]);
  return (
    <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_22rem] lg:grid-rows-[auto_1fr]">
      <AddressStep addresses={addresses} defaults={defaults} />
      <ActionForm action={placeOrderAction} id={FORM_ID} className="contents">
        {(state) => (
          <>
            <input type="hidden" name="idempotencyKey" value={key} />
            <PaymentStep methods={methods} method={method} onChange={setMethod} isSandbox={isSandbox} noteError={state.fieldErrors?.note} />
            <aside aria-label="Sipariş özeti" className="self-start rounded-card bg-sand p-6 lg:sticky lg:top-34 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              {totals}
              <CheckboxField name="acceptTerms" required className="mt-6" error={state.fieldErrors?.acceptTerms} label={TermsLabel} />
              <FormMessage state={{ ok: state.ok, message: state.fieldErrors?.addressId ?? state.message }} className="mt-4" />
              <SubmitButton size="lg" className="mt-5 w-full" disabled={methods.length === 0 || addresses.length === 0} pendingLabel="Sipariş oluşturuluyor">
                <LockKeyhole aria-hidden className="size-4.5" />{method === "BANK_TRANSFER" ? "Siparişi ver" : "Ödemeye geç"}
              </SubmitButton>
              {addresses.length === 0 && <p className="mt-2 text-sm text-muted">Önce teslimat adresinizi kaydedin.</p>}
            </aside>
          </>
        )}
      </ActionForm>
    </div>
  );
}
