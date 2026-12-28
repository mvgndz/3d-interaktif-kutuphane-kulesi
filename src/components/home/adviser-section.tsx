import { ArrowUpRight } from "lucide-react";
import { OpenChatButton } from "@/components/chat/open-chat-button";

const PROMPTS = [
  "Suç ve Ceza’yı sevdim, benzer ne önerirsiniz?",
  "Uzun bir yolculuk için kısa öyküler arıyorum",
  "Babama tarih kitabı alacağım, bütçem 300 TL",
];

export function AdviserSection() {
  return (
    <section aria-labelledby="danisman-baslik" className="mt-20 bg-[#4a2e17] text-paper lg:mt-28">
      <div className="container-page grid gap-10 py-16 lg:grid-cols-[1fr_1.15fr] lg:items-center lg:gap-20 lg:py-20">
        <div>
          <h2 id="danisman-baslik" className="text-[2rem] leading-[1.15] sm:text-[2.6rem]">Ne okuyacağınızı bilmiyorsanız sorun</h2>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-paper/85">Kitap danışmanı zevkinizi, bütçenizi ve kime aldığınızı dinler; yalnızca raftaki kitaplardan önerir. Fiyat ve stok bilgisi her zaman günceldir.</p>
          <OpenChatButton className="mt-7 inline-flex min-h-13 items-center rounded-md bg-gold px-7 font-semibold text-night transition-colors hover:bg-[#e8bd7a]">Danışmana yazın</OpenChatButton>
        </div>
        <ul className="divide-y divide-white/20 border-y border-white/20">
          {PROMPTS.map((prompt) => (
            <li key={prompt}>
              <OpenChatButton prompt={prompt} className="group flex w-full items-center justify-between gap-6 py-5 text-left font-serif text-xl leading-snug hover:text-gold sm:text-2xl">
                “{prompt}”
                <ArrowUpRight aria-hidden className="size-6 shrink-0 text-gold transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </OpenChatButton>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
