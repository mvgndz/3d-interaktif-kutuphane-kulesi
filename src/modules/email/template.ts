import { SITE } from "@/lib/site";

export type MailBlock =
  | { type: "text"; value: string }
  | { type: "button"; label: string; url: string }
  | { type: "rows"; rows: [label: string, value: string][] };

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function renderBlock(block: MailBlock): string {
  switch (block.type) {
    case "text":
      return `<p style="margin:0 0 16px;line-height:1.6">${escapeHtml(block.value)}</p>`;
    case "button":
      return `<p style="margin:24px 0"><a href="${escapeHtml(block.url)}" style="background:#85511a;color:#fff;text-decoration:none;padding:12px 22px;border-radius:6px;display:inline-block;font-weight:600">${escapeHtml(block.label)}</a></p>`;
    case "rows":
      return `<table style="width:100%;border-collapse:collapse;margin:0 0 20px">${block.rows
        .map(([label, value]) => `<tr><td style="padding:8px 0;border-bottom:1px solid #e6dac6;color:#6b5a4c">${escapeHtml(label)}</td><td style="padding:8px 0;border-bottom:1px solid #e6dac6;text-align:right">${escapeHtml(value)}</td></tr>`)
        .join("")}</table>`;
  }
}

/** Tüm e-postaların ortak HTML ve düz metin hâli. Kullanıcı verisi kaçışlanır. */
export function renderMail(title: string, blocks: MailBlock[]): { html: string; text: string } {
  const html = `<!doctype html><html lang="tr"><body style="margin:0;background:#f4ecdf;padding:32px 16px;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#2b1d14"><div style="max-width:560px;margin:0 auto;background:#fffdf8;border-radius:10px;padding:32px"><p style="margin:0 0 24px;font-family:Georgia,serif;font-size:20px;font-weight:700;color:#85511a">${SITE.name}</p><h1 style="margin:0 0 16px;font-family:Georgia,serif;font-size:24px;line-height:1.3">${escapeHtml(title)}</h1>${blocks.map(renderBlock).join("")}<p style="margin:28px 0 0;font-size:13px;color:#6b5a4c">${SITE.name} · masterstore.cc</p></div></body></html>`;
  const text = [
    title,
    ...blocks.map((block) => {
      if (block.type === "text") return block.value;
      if (block.type === "button") return `${block.label}: ${block.url}`;
      return block.rows.map(([label, value]) => `${label}: ${value}`).join("\n");
    }),
    SITE.name,
  ].join("\n\n");
  return { html, text };
}
