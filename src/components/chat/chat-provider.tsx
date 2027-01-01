"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

const ChatPanel = dynamic(() => import("./chat-panel").then((module) => module.ChatPanel), { ssr: false });

export type ChatOpening = { prompt?: string; book?: { slug: string; title: string } };
type ChatContextValue = { isOpen: boolean; open: (opening?: ChatOpening) => void; close: () => void };
const ChatContext = createContext<ChatContextValue>({ isOpen: false, open: () => {}, close: () => {} });
export const useChat = () => useContext(ChatContext);

/** Panel kodu ilk açılışta indirilir; danışmanı kullanmayan ziyaretçiye yük olmaz. */
export function ChatProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const [opening, setOpening] = useState<(ChatOpening & { key: number }) | null>(null);
  const open = useCallback((next: ChatOpening = {}) => {
    setOpening({ ...next, key: Date.now() });
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);
  const value = useMemo(() => ({ isOpen, open, close }), [isOpen, open, close]);
  return (
    <ChatContext value={value}>
      {children}
      {opening && <ChatPanel isOpen={isOpen} opening={opening} onClose={close} />}
    </ChatContext>
  );
}
