"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { type ActionState, IDLE } from "@/lib/action-state";
import { Alert } from "./feedback";

const PendingContext = createContext(false);
export const useActionFormPending = () => useContext(PendingContext);

type FormAction<T> = (state: ActionState<T>, formData: FormData) => Promise<ActionState<T>>;
type Props<T> = Omit<ComponentProps<"form">, "action" | "children" | "onSubmit"> & {
  action: FormAction<T>;
  children: ReactNode | ((state: ActionState<T>) => ReactNode);
  onSuccess?: (state: ActionState<T>) => void;
  /** Geri alınamaz işlemlerde sorulacak soru. */
  confirmText?: string;
  resetOnSuccess?: boolean;
};

/**
 * Sunucu eylemi formu. Hatalı gönderimde yazılanları korur ve ilk hatalı alana odaklanır.
 * JavaScript yüklenmeden de sıradan form olarak gönderilir; onay sorusu olan işlemler ise bekler.
 */
export function ActionForm<T = undefined>({ action, children, onSuccess, confirmText, resetOnSuccess, ...props }: Props<T>) {
  const [state, formAction, isPending] = useActionState<ActionState<T>, FormData>(action as never, IDLE as never);
  const form = useRef<HTMLFormElement>(null);
  const latestOnSuccess = useRef(onSuccess);
  useEffect(() => {
    latestOnSuccess.current = onSuccess;
  });

  useEffect(() => {
    if (state.fieldErrors) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    if (!state.ok) return;
    if (resetOnSuccess) form.current?.reset();
    latestOnSuccess.current?.(state);
  }, [state, resetOnSuccess]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending || (confirmText && !window.confirm(confirmText))) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(event.currentTarget, submitter);
    startTransition(() => formAction(data));
  };

  return (
    <form {...props} ref={form} method={confirmText ? "post" : undefined} action={confirmText ? undefined : formAction} onSubmit={submit} noValidate>
      <PendingContext value={isPending}>{typeof children === "function" ? children(state) : children}</PendingContext>
    </form>
  );
}

/** Formun genel sonucu. Alan hataları alanların altında gösterilir. */
export function FormMessage({ state, className }: { state: ActionState<unknown>; className?: string }) {
  if (!state.message) return null;
  return <Alert tone={state.ok ? "success" : "danger"} className={className}>{state.message}</Alert>;
}
