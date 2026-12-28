import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const CONTROL =
  "w-full rounded-md border border-line-strong/70 bg-surface px-3.5 text-ink placeholder:text-muted/80 transition-colors hover:border-ink/60 focus:border-brand focus:outline-3 focus:outline-brand/25 aria-invalid:border-wine disabled:bg-sand disabled:text-muted";

type FieldProps = { label: string; error?: string; hint?: ReactNode; className?: string; hideLabel?: boolean; hideOptional?: boolean };

/** Etiket, ipucu ve hata iletisini aria ile denetime bağlar. */
function FieldShell({ id, label, error, hint, className, hideLabel, hideOptional, required, children }: FieldProps & { id: string; required?: boolean; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className={cn("mb-1.5 block text-sm font-semibold", hideLabel && "sr-only")}>
        {label}
        {!required && !hideLabel && !hideOptional && <span className="font-normal text-muted"> (isteğe bağlı)</span>}
      </label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-wine">{error}</p>}
    </div>
  );
}

const describe = (id: string, error?: string, hint?: ReactNode) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

export function TextField({ label, error, hint, className, hideLabel, hideOptional, required = true, ...props }: FieldProps & Omit<ComponentProps<"input">, "className">) {
  const generated = useId();
  const id = props.id ?? generated;
  return (
    <FieldShell {...{ id, label, error, hint, className, hideLabel, hideOptional, required }}>
      <input {...props} id={id} required={required} aria-invalid={error ? true : undefined} aria-describedby={describe(id, error, hint)} className={cn(CONTROL, "h-11", props.type === "file" && "py-1.5 pl-1.5 text-sm file:mr-3 file:h-full file:rounded file:border-0 file:bg-sand file:px-4 file:font-semibold file:text-ink")} />
    </FieldShell>
  );
}

export function TextArea({ label, error, hint, className, hideLabel, hideOptional, required = true, rows = 4, ...props }: FieldProps & Omit<ComponentProps<"textarea">, "className">) {
  const generated = useId();
  const id = props.id ?? generated;
  return (
    <FieldShell {...{ id, label, error, hint, className, hideLabel, hideOptional, required }}>
      <textarea {...props} id={id} rows={rows} required={required} aria-invalid={error ? true : undefined} aria-describedby={describe(id, error, hint)} className={cn(CONTROL, "py-2.5 leading-relaxed")} />
    </FieldShell>
  );
}

export function SelectField({ label, error, hint, className, hideLabel, hideOptional, required = true, children, ...props }: FieldProps & Omit<ComponentProps<"select">, "className">) {
  const generated = useId();
  const id = props.id ?? generated;
  return (
    <FieldShell {...{ id, label, error, hint, className, hideLabel, hideOptional, required }}>
      <select {...props} id={id} required={required} aria-invalid={error ? true : undefined} aria-describedby={describe(id, error, hint)} className={cn(CONTROL, "h-11 pr-8")}>
        {children}
      </select>
    </FieldShell>
  );
}

export function CheckboxField({ label, error, className, ...props }: { label: ReactNode; error?: string; className?: string } & Omit<ComponentProps<"input">, "className" | "type">) {
  const generated = useId();
  const id = props.id ?? generated;
  return (
    <div className={className}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
        <input {...props} id={id} type="checkbox" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} className="mt-0.5 size-5 shrink-0 accent-brand" />
        <span>{label}</span>
      </label>
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-wine">{error}</p>}
    </div>
  );
}
