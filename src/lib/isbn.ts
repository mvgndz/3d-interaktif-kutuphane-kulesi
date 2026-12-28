export const normalizeIsbn = (input: string) => input.replace(/[\s-]/g, "");

export function isValidIsbn13(input: string): boolean {
  if (!/^97[89]\d{10}$/.test(input)) return false;
  const sum = [...input].reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return sum % 10 === 0;
}

export const formatIsbn = (isbn: string) => `${isbn.slice(0, 3)}-${isbn.slice(3, 6)}-${isbn.slice(6, 12)}-${isbn.slice(12)}`;
