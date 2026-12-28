import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/ui/navigation";

export function PageHeader({ title, crumbs, children }: { title: string; crumbs: Crumb[]; children?: ReactNode }) {
  return (
    <header className="mb-10 pt-6">
      <Breadcrumbs items={crumbs} />
      <h1 className="mt-5 text-4xl leading-tight sm:text-[2.75rem]">{title}</h1>
      {children && <div className="mt-3 max-w-2xl text-lg leading-relaxed text-muted">{children}</div>}
    </header>
  );
}
