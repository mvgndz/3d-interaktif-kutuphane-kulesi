"use client";

import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { useActionFormPending } from "./action-form";
import { Button, type ButtonStyle } from "./button";

/** Gönderim sürerken kilitlenir; çift tıklama ikinci isteği göndermez. */
export function SubmitButton({ children, pendingLabel, disabled, ...props }: ComponentProps<"button"> & ButtonStyle & { pendingLabel?: string }) {
  const formPending = useActionFormPending();
  const pending = useFormStatus().pending || formPending;
  return (
    <Button type="submit" disabled={pending || disabled} aria-busy={pending} {...props}>
      {pending && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
