import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Tone } from "@/modules/orders/status";

const ALERTS = {
  info: { icon: Info, className: "border-line-strong/40 bg-sand text-ink" },
  success: { icon: CircleCheck, className: "border-sage/40 bg-[#eaf0e4] text-[#2c4529]" },
  warning: { icon: TriangleAlert, className: "border-gold bg-[#fdf1d8] text-[#5e4108]" },
  danger: { icon: CircleAlert, className: "border-wine/40 bg-[#fbe9e4] text-[#7f281d]" },
} as const;

export function Alert({ tone = "info", title, children, className }: { tone?: keyof typeof ALERTS; title?: string; children?: ReactNode; className?: string }) {
  const { icon: Icon, className: toneClass } = ALERTS[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex gap-3 rounded-md border px-4 py-3 text-[0.95rem] leading-relaxed", toneClass, className)}>
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        {children}
      </div>
    </div>
  );
}

const BADGES: Record<Tone, string> = {
  neutral: "bg-sand text-ink",
  info: "bg-[#e3ebf0] text-[#24465c]",
  success: "bg-[#e2ecdc] text-[#2f4d2b]",
  warning: "bg-[#fbe8bf] text-[#684706]",
  danger: "bg-[#f8ddd6] text-[#86291c]",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cn("inline-flex items-center rounded px-2 py-0.5 text-[0.8rem] font-semibold whitespace-nowrap", BADGES[tone])}>{children}</span>;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line-strong/50 px-6 py-14 text-center">
      <h2 className="text-xl">{title}</h2>
      {children && <p className="mx-auto mt-2 max-w-md text-muted">{children}</p>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
