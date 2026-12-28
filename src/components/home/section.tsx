import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Section({ id, title, intro, link, children, className }: { id: string; title: string; intro?: string; link?: { href: string; label: string }; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("container-page mt-20 lg:mt-28", className)}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <h2 id={id} className="text-[1.75rem] leading-tight sm:text-[2.1rem]">{title}</h2>
          {intro && <p className="mt-1.5 max-w-xl text-muted">{intro}</p>}
        </div>
        {link && <Link href={link.href} className="link inline-flex min-h-11 items-center font-semibold">{link.label}</Link>}
      </div>
      {children}
    </section>
  );
}
