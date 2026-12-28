"use client";

import { MessageCircleQuestionMark } from "lucide-react";
import type { ReactNode } from "react";
import { useChat, type ChatOpening } from "./chat-provider";

export function OpenChatButton({ children, className, ...opening }: ChatOpening & { children: ReactNode; className?: string }) {
  const { open } = useChat();
  return <button type="button" aria-haspopup="dialog" onClick={() => open(opening)} className={className}>{children}</button>;
}

/** Sağ alttaki sabit giriş. */
export function ChatLauncher() {
  const { isOpen, open } = useChat();
  if (isOpen) return null;
  return (
    <button type="button" aria-haspopup="dialog" onClick={() => open()} className="fixed right-4 bottom-4 z-50 flex h-13 items-center gap-2 rounded-full bg-night px-4 font-semibold text-paper shadow-pop transition-colors hover:bg-brand-dark sm:right-6 sm:bottom-6 sm:px-5 print:hidden">
      <MessageCircleQuestionMark aria-hidden className="size-5.5 text-gold" />
      <span className="max-sm:sr-only">Kitap danışmanı</span>
    </button>
  );
}
