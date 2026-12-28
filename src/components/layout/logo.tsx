import Link from "next/link";
import { cn } from "@/lib/cn";
import { SITE } from "@/lib/site";

/** Rafta duran üç kitap sırtı. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path fill="currentColor" d="M3 27h26v2.5H3z" />
      <path fill="currentColor" d="M5 6h6v20H5z" />
      <path fill="#d9a95f" d="M12.5 10h5v16h-5z" />
      <path fill="currentColor" d="m19 8.1 4.9-1.4 4.6 18.1-4.8 1.3z" />
    </svg>
  );
}

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} aria-label={`${SITE.name} ana sayfa`} className={cn("inline-flex items-center gap-2 font-serif text-[1.4rem] font-semibold tracking-[-0.02em]", className)}>
      <LogoMark className="size-8" />
      {SITE.name}
    </Link>
  );
}
