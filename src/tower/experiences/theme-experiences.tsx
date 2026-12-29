"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import type { TowerBook } from "../adapters/picks-logic";
import type { EffectName } from "../audio/config";
import { PHILOSOPHERS } from "../themes/content";
import { THEMES, type ThemeId } from "../themes/registry";
import { CASE, DILEMMAS, ERAS, lineOf, LINES, MOODS, type Era, type Line, type Mood } from "./content";
import { Choice, PaperSheet, Picks } from "./paper-sheet";
import type { Passport, StampId } from "./passport-store";

export type ExperienceProps = {
  onClose: () => void;
  onOpen: (book: TowerBook) => void;
  onStamp: (id: StampId, choice?: Pick<Passport, "line" | "mood" | "era">) => void;
  play: (effect: EffectName) => void;
};

const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 font-semibold text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50";

function Dilemma({ onClose, onOpen, onStamp, play }: ExperienceProps) {
  const [answers, setAnswers] = useState<Line[]>([]);
  const question = DILEMMAS[answers.length];
  const line = lineOf(answers);
  const answer = (next: Line) => {
    play("brass");
    const all = [...answers, next];
    setAnswers(all);
    if (all.length === DILEMMAS.length) onStamp("ikilem", { line: lineOf(all) });
  };
  return (
    <PaperSheet id="ikilem-baslik" kicker={THEMES.philosophy.nook} title={THEMES.philosophy.title} closeLabel="İkilemi kapat" onClose={onClose}>
      {question ? (
        <div key={answers.length} className="kule-belir">
          <p className="text-sm text-muted">Soru {answers.length + 1} / {DILEMMAS.length}</p>
          <h3 className="mt-1 text-[1.5rem] leading-snug" aria-live="polite">{question.question}</h3>
          <div className="mt-4 space-y-2.5">{question.answers.map(({ text, line: value }) => <Choice key={text} label={text} onClick={() => answer(value)} />)}</div>
          {answers.length === 0 && (
            <div className="mt-7 border-t border-line pt-4 text-[0.95rem]">
              {PHILOSOPHERS.map(({ name, quote, source }) => <p key={name} className="mt-2 leading-snug"><q className="font-serif text-lg">{quote}</q> <span className="text-muted">{name}, {source}</span></p>)}
            </div>
          )}
        </div>
      ) : (
        <div className="kule-belir" aria-live="polite">
          <h3 className="text-[1.7rem] leading-tight">{LINES[line].name}</h3>
          <p className="mt-2 leading-relaxed">{LINES[line].reading}</p>
          <button type="button" onClick={() => setAnswers([])} className="mt-3 inline-flex min-h-10 items-center gap-2 font-semibold text-brand"><RotateCcw aria-hidden className="size-4" />Yeniden yanıtla</button>
          <Picks title="Bu çizgiden üç kitap" trail={line} onOpen={onOpen} />
        </div>
      )}
    </PaperSheet>
  );
}

function MiniCase({ onClose, onOpen, onStamp, play }: ExperienceProps) {
  const [opened, setOpened] = useState<readonly string[]>([]);
  const [suspect, setSuspect] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<string | null>(null);
  const isSolved = verdict === CASE.culprit;
  const accused = CASE.suspects.find(({ id }) => id === verdict);
  const close = () => {
    setVerdict(suspect);
    play(suspect === CASE.culprit ? "stamp" : "paper");
    if (suspect === CASE.culprit) onStamp("vaka");
  };
  return (
    <PaperSheet id="vaka-baslik" kicker={THEMES.mystery.title} title={CASE.title} closeLabel="Dosyayı bırak" onClose={onClose}>
      <p className="leading-relaxed">{CASE.summary}</p>
      <h3 className="mt-5 text-[1.35rem]">İpuçları <span className="font-sans text-sm font-normal text-muted">{opened.length} / {CASE.clues.length} okundu</span></h3>
      <ul className="mt-2 grid grid-cols-2 gap-2.5">
        {CASE.clues.map(({ id, title, text }) => {
          const isOpen = opened.includes(id);
          return (
            <li key={id} className={isOpen ? "col-span-2" : ""}>
              <button type="button" aria-expanded={isOpen} onClick={() => { play("paper"); setOpened(isOpen ? opened.filter((item) => item !== id) : [...opened, id]); }} className="h-full min-h-14 w-full rounded-md border border-line-strong/40 bg-[#fffaf0] px-4 py-3 text-left shadow-[0_2px_0_rgb(43_29_20/0.12)] transition-colors hover:border-brand">
                <span className="font-semibold">{title}</span>
                {isOpen && <span className="kule-belir mt-1 block leading-snug">{text}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <fieldset className="mt-6" disabled={isSolved}>
        <legend className="font-serif text-[1.35rem] font-semibold">Sayfayı kim aldı?</legend>
        <div className="mt-2 space-y-2">
          {CASE.suspects.map(({ id, name, role, statement }) => (
            <label key={id} className="flex cursor-pointer gap-3 rounded-xl border border-line-strong/40 bg-white/40 px-4 py-3 has-checked:border-brand has-checked:bg-white/90">
              <input type="radio" name="supheli" value={id} checked={suspect === id} onChange={() => { setSuspect(id); setVerdict(null); }} className="mt-1 size-4.5 shrink-0 accent-brand" />
              <span className="leading-snug"><b className="font-semibold">{name}</b>, {role.toLocaleLowerCase("tr-TR")}<span className="mt-0.5 block text-[0.95rem] text-muted">{statement}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {!isSolved && <button type="button" disabled={!suspect} onClick={close} className={`${primary} mt-4 w-full`}>Dosyayı Kapat</button>}
      <div aria-live="polite">
        {accused && !isSolved && <p className="kule-belir mt-4 border-l-2 border-wine pl-4 leading-snug"><b className="font-semibold">Bu iddia tutmuyor.</b> {accused.verdict}</p>}
        {isSolved && <div className="kule-belir mt-5 border-y border-line py-4"><p className="font-serif text-xl font-semibold text-sage">Dosya kapandı</p><p className="mt-1 leading-relaxed">{CASE.solution}</p></div>}
      </div>
      {isSolved && <Picks title="Masandaki gerçek dosyalar" trail="vaka" onOpen={onOpen} />}
    </PaperSheet>
  );
}

function MoodPicker({ onClose, onOpen, onStamp, play }: ExperienceProps) {
  const [mood, setMood] = useState<Mood | null>(null);
  return (
    <PaperSheet id="ruh-baslik" kicker={THEMES.literature.nook} title={THEMES.literature.title} closeLabel="Seçkiyi kapat" onClose={onClose}>
      <p className="leading-relaxed">Bu akşam nasıl bir kitap iyi gelir?</p>
      <div className="mt-4 space-y-2.5">
        {(Object.keys(MOODS) as Mood[]).map((id) => <Choice key={id} label={MOODS[id].label} hint={MOODS[id].hint} isActive={mood === id} onClick={() => { play("paper"); setMood(id); onStamp("secki", { mood: id }); }} />)}
      </div>
      {mood && <Picks title="Tadımlık üç kitap" note={`${MOODS[mood].reason}; tür, sayfa sayısı ve tanıtım yazısına göre seçildi.`} trail={mood} hasTaste onOpen={onOpen} />}
    </PaperSheet>
  );
}

function Timeline({ onClose, onOpen, onStamp, play }: ExperienceProps) {
  const [era, setEra] = useState<Era | null>(null);
  return (
    <PaperSheet id="zaman-baslik" kicker={THEMES.history_science_art.nook} title={THEMES.history_science_art.title} closeLabel="Zaman şeridini kapat" onClose={onClose}>
      <p className="leading-relaxed">Küreyi hangi döneme çevirelim?</p>
      <ol className="mt-4 space-y-1 border-l-2 border-brand/45">
        {(Object.keys(ERAS) as Era[]).map((id) => (
          <li key={id} className="relative pl-6">
            <span aria-hidden className={`absolute top-6 -left-[7px] size-3 rounded-full border-2 border-brand ${era === id ? "bg-brand" : "bg-[#f4efe3]"}`} />
            <button type="button" aria-pressed={era === id} onClick={() => { play("brass"); setEra(id); onStamp("secki", { era: id }); }} className="w-full rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-black/5 aria-pressed:bg-white/80">
              <span className="block text-sm font-medium text-brand">{ERAS[id].when}</span>
              <span className="block font-serif text-[1.35rem] leading-tight font-semibold">{ERAS[id].label}</span>
              <span className="block text-sm text-muted">{ERAS[id].hint}</span>
            </button>
          </li>
        ))}
      </ol>
      {era && <Picks title={`${ERAS[era].label} için üç kitap`} note="Konusu bu döneme en yakın kitaplar önce gelir." trail={era} onOpen={onOpen} />}
    </PaperSheet>
  );
}

const EXPERIENCES: Record<ThemeId, (props: ExperienceProps) => React.JSX.Element> = { philosophy: Dilemma, mystery: MiniCase, literature: MoodPicker, history_science_art: Timeline };

export function ThemeExperience({ theme, ...props }: ExperienceProps & { theme: ThemeId }) {
  const Experience = EXPERIENCES[theme];
  return <Experience {...props} />;
}
