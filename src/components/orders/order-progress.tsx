import { Check } from "lucide-react";
import type { OrderStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: "PENDING_PAYMENT", label: "Sipariş alındı" },
  { status: "PAID", label: "Ödeme alındı" },
  { status: "PREPARING", label: "Hazırlanıyor" },
  { status: "SHIPPED", label: "Kargoda" },
  { status: "DELIVERED", label: "Teslim edildi" },
];

export function OrderProgress({ status }: { status: OrderStatus }) {
  const current = STEPS.findIndex((step) => step.status === status);
  if (current === -1) return null;
  return (
    <ol aria-label="Sipariş aşamaları" className="mb-10 grid gap-3 sm:grid-cols-5 sm:gap-2">
      {STEPS.map((step, index) => {
        const isDone = index <= current;
        return (
          <li key={step.status} aria-current={index === current ? "step" : undefined} className={cn("flex items-center gap-3 border-t-3 pt-2 sm:block", isDone ? "border-sage" : "border-line text-muted")}>
            <span className={cn("text-sm", isDone && "font-semibold")}>{isDone && <Check aria-hidden className="mr-1 inline size-4 text-sage" />}{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
