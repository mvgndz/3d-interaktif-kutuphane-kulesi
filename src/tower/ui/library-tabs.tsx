"use client";

/** Pasaport ile favoriler aynı panelin iki yüzüdür; dar ekranda üst barda tek simge yeter. */
export function LibraryTabs({ current, onChange }: { current: "pasaport" | "favoriler"; onChange: (next: "pasaport" | "favoriler") => void }) {
  return (
    <div role="group" aria-label="Kitaplığım" className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-black/6 p-1">
      {(["pasaport", "favoriler"] as const).map((id) => (
        <button key={id} type="button" aria-pressed={current === id} onClick={() => onChange(id)} className="min-h-10 rounded-full text-[0.95rem] font-semibold transition-colors hover:bg-black/5 aria-pressed:bg-brand aria-pressed:text-white">{id === "pasaport" ? "Pasaport" : "Favorilerim"}</button>
      ))}
    </div>
  );
}
