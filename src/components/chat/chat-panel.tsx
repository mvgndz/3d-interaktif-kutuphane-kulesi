"use client";

import { ArrowUp, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { MAX_MESSAGE_LENGTH } from "@/modules/chatbot/schemas";
import type { ChatOpening } from "./chat-provider";
import { ChatBookList } from "./chat-books";
import { useChatConversation, type Message } from "./use-chat-conversation";

export const SAMPLE_PROMPTS = ["250 TL altında sürükleyici bir roman", "Felsefeye nereden başlamalıyım?", "8 yaşındaki bir çocuk için kitap"];

function Bubble({ message, onNavigate }: { message: Message; onNavigate: () => void }) {
  if (message.role === "user") return <li className="ml-10 self-end rounded-md bg-brand px-4 py-2.5 leading-relaxed text-white"><span className="sr-only">Siz: </span>{message.text}</li>;
  return (
    <li className="mr-4">
      <p className={cn("rounded-md px-4 py-3 leading-relaxed whitespace-pre-line", message.failed ? "bg-[#fbe9e4] text-[#7f281d]" : "bg-sand")}><span className="sr-only">Danışman: </span>{message.text}</p>
      {message.reply && <ChatBookList reply={message.reply} onNavigate={onNavigate} />}
    </li>
  );
}

export function ChatPanel({ isOpen, opening, onClose }: { isOpen: boolean; opening: ChatOpening & { key: number }; onClose: () => void }) {
  const { messages, isWaiting, send, clear } = useChatConversation();
  const [draft, setDraft] = useState("");
  const [dismissedBook, setDismissedBook] = useState<number | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const handledOpening = useRef<number | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const book = dismissedBook === opening.key ? undefined : opening.book;

  useEffect(() => {
    if (!isOpen || handledOpening.current === opening.key) return;
    handledOpening.current = opening.key;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    input.current?.focus();
    if (opening.prompt) void send(opening.prompt, opening.book?.slug);
  }, [isOpen, opening, send]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, isWaiting, isOpen]);

  const close = () => {
    onClose();
    returnFocus.current?.focus();
  };
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (isWaiting || draft.trim().length < 2) return;
    void send(draft, book?.slug);
    setDraft("");
  };
  // Tıklanan düğme listeden kalkar; odak sohbette kalmalı ki klavyeyle okunabilsin ve Esc çalışsın.
  const sendSample = (prompt: string) => {
    void send(prompt, book?.slug);
    log.current?.focus();
  };
  const startOver = () => {
    clear();
    input.current?.focus();
  };
  const onComposerKey = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };
  const closeOnSmallScreen = () => {
    if (window.matchMedia("(max-width: 639px)").matches) onClose();
  };

  return (
    <section
      role="dialog"
      aria-label="Kitap danışmanı"
      hidden={!isOpen}
      onKeyDown={(event) => event.key === "Escape" && close()}
      className="fixed inset-0 z-58 flex flex-col bg-surface shadow-pop hidden:hidden sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(42rem,calc(100dvh-3rem))] sm:w-[25rem] sm:animate-rise sm:rounded-lg sm:border sm:border-line print:hidden [&[hidden]]:hidden"
    >
      <header className="flex items-center gap-1 bg-night py-3 pr-2 pl-5 text-paper sm:rounded-t-lg">
        <div className="grow">
          <h2 className="text-lg leading-tight">Kitap danışmanı</h2>
          <p className="text-sm text-paper/75">Yapay zekâ destekli, öneriler katalogdan</p>
        </div>
        {messages.length > 0 && <button type="button" onClick={startOver} disabled={isWaiting} aria-label="Sohbeti temizle" className="grid size-11 place-items-center rounded-md hover:bg-white/15"><RotateCcw aria-hidden className="size-5" /></button>}
        <button type="button" onClick={close} aria-label="Danışmanı kapat" className="grid size-11 place-items-center rounded-md hover:bg-white/15"><X aria-hidden className="size-5" /></button>
      </header>

      <div ref={log} role="region" aria-label="Sohbet" tabIndex={0} className="grow overflow-y-auto overscroll-contain px-4 py-5">
        {messages.length === 0 && (
          <div>
            <p className="leading-relaxed">Sevdiğiniz bir kitabı, bir türü veya bütçenizi yazın; raftan size uygun olanları getireyim.</p>
            <ul className="mt-4 space-y-2">
              {SAMPLE_PROMPTS.map((prompt) => (
                <li key={prompt}><button type="button" onClick={() => sendSample(prompt)} className="min-h-11 w-full rounded-md border border-line-strong/50 px-4 py-2 text-left hover:border-brand hover:text-brand">{prompt}</button></li>
              ))}
            </ul>
          </div>
        )}
        <ul aria-live="polite" aria-relevant="additions" className="flex flex-col gap-4">
          {messages.map((message, index) => <Bubble key={index} message={message} onNavigate={closeOnSmallScreen} />)}
          {isWaiting && <li className="mr-auto animate-pulse rounded-md bg-sand px-4 py-3 text-muted">Raflara bakıyorum…</li>}
        </ul>
      </div>

      <form onSubmit={submit} className="border-t border-line p-3">
        {book && (
          <p className="mb-2 flex items-center justify-between gap-2 rounded bg-sand py-1 pr-1 pl-3 text-sm">
            <span className="truncate">Konu: <b>{book.title}</b></span>
            <button type="button" onClick={() => setDismissedBook(opening.key)} aria-label="Kitap konusunu kaldır" className="grid size-8 shrink-0 place-items-center rounded hover:bg-line"><X aria-hidden className="size-4" /></button>
          </p>
        )}
        <div className="flex items-end gap-2">
          <label htmlFor="danisman-mesaj" className="sr-only">Mesajınız</label>
          <textarea ref={input} id="danisman-mesaj" rows={2} value={draft} maxLength={MAX_MESSAGE_LENGTH} onChange={(event) => setDraft(event.target.value)} onKeyDown={onComposerKey} placeholder="Ne okumak istersiniz?" className="grow resize-none rounded-md border border-line-strong/70 bg-white px-3 py-2 leading-snug placeholder:text-muted focus:border-brand focus:outline-3 focus:outline-brand/25" />
          <button type="submit" aria-disabled={isWaiting || draft.trim().length < 2} aria-label="Gönder" className="grid size-11 shrink-0 place-items-center rounded-md bg-brand text-white hover:bg-brand-dark aria-disabled:cursor-not-allowed aria-disabled:opacity-50"><ArrowUp aria-hidden className="size-5" /></button>
        </div>
        <p className="mt-2 text-xs text-muted">Yanıtlar hatalı olabilir. Kişisel bilgi yazmayın; mesajınız yanıt için Google Gemini’ye iletilir.</p>
      </form>
    </section>
  );
}
