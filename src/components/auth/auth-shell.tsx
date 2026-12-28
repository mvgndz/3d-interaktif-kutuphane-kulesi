import type { ReactNode } from "react";

export function AuthShell({ title, intro, children, footer }: { title: string; intro?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="container-page pt-12 lg:pt-20">
      <div className="mx-auto max-w-md">
        <h1 className="text-4xl leading-tight">{title}</h1>
        {intro && <p className="mt-2 text-lg text-muted">{intro}</p>}
        <div className="mt-8">{children}</div>
        {footer && <p className="mt-8 border-t border-line pt-6">{footer}</p>}
      </div>
    </div>
  );
}
