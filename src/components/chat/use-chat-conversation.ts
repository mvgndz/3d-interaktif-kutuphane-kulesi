"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatReply } from "@/modules/chatbot/schemas";

export type Message = { role: "user"; text: string } | { role: "assistant"; text: string; reply?: ChatReply; failed?: boolean };

const STORAGE_KEY = "ms-danisman";
const NETWORK_ERROR = "Bağlantı kurulamadı. İnternetinizi denetleyip yeniden gönderin.";

function restore(): Message[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(saved) ? (saved as Message[]) : [];
  } catch {
    return []; // Bozuk veya erişilemeyen kayıt: sohbet boş başlar.
  }
}

/** Sohbet yalnızca bu sekmede tutulur; sunucuya mesaj geçmişi kaydedilmez. */
export function useChatConversation() {
  const [messages, setMessages] = useState<Message[]>(restore);
  const [isWaiting, setWaiting] = useState(false);
  const busy = useRef(false);
  const latest = useRef(messages);

  useEffect(() => {
    latest.current = messages;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-20)));
    } catch {
      // Depolama kapalıysa sohbet bellekte sürer.
    }
  }, [messages]);

  const send = useCallback(async (text: string, bookSlug?: string) => {
    const message = text.trim();
    if (message.length < 2 || busy.current) return;
    busy.current = true;
    const history = latest.current.filter((item) => !("failed" in item && item.failed)).slice(-4).map(({ role, text: body }) => ({ role, text: body.slice(0, 300) }));
    setMessages((current) => [...current, { role: "user", text: message }]);
    setWaiting(true);
    let answer: Message;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, history, bookSlug }),
        signal: AbortSignal.timeout(40_000),
      });
      const body = (await response.json()) as ChatReply & { error?: { message: string } };
      answer = response.ok ? { role: "assistant", text: body.answer, reply: body } : { role: "assistant", text: body.error?.message ?? NETWORK_ERROR, failed: true };
    } catch {
      answer = { role: "assistant", text: NETWORK_ERROR, failed: true };
    }
    setMessages((current) => [...current, answer]);
    setWaiting(false);
    busy.current = false;
  }, []);

  const clear = useCallback(() => setMessages([]), []);
  return { messages, isWaiting, send, clear };
}
