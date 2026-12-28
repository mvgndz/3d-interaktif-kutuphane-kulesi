/** Excel, = + - @ ile başlayan hücreyi formül sayar; müşteri adı gibi dış veriyle çalıştırılmasın. */
const neutralize = (value: string) => (/^[=+\-@\t\r]/.test(value) && !/^-?\d+([.,]\d+)?$/.test(value) ? `'${value}` : value);

/** Türkçe Excel ayracı olan noktalı virgülle ve UTF-8 imzasıyla yazar. */
export function toCsv(header: string[], rows: (string | number)[][]): string {
  const cell = (value: string | number) => {
    const text = neutralize(String(value));
    return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return `\uFEFF${[header, ...rows].map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;
}

/** Tırnaklı alanları ve alan içi satır sonlarını destekler; ayraç başlık satırından bulunur. */
export function parseCsv(input: string): Record<string, string>[] {
  const text = input.replace(/^\uFEFF/, "");
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const separator = firstLine.split(";").length >= firstLine.split(",").length ? ";" : ",";
  const rows: string[][] = [[]];
  let field = "";
  let isQuoted = false;
  const endField = () => {
    rows.at(-1)!.push(field);
    field = "";
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (isQuoted) {
      if (char !== '"') field += char;
      else if (text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else isQuoted = false;
    } else if (char === '"' && field === "") isQuoted = true;
    else if (char === separator) endField();
    else if (char === "\n") {
      endField();
      rows.push([]);
    } else if (char !== "\r") field += char;
  }
  endField();
  const [header = [], ...body] = rows;
  const names = header.map((name) => name.trim());
  return body.filter((row) => row.some((value) => value.trim())).map((row) => Object.fromEntries(names.map((name, index) => [name, (row[index] ?? "").trim()])));
}
