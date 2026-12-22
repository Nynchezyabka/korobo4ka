/** Русское склонение: plural(3, ["записка", "записки", "записок"]) → "записки" */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b === 1) return forms[0];
  if (b >= 2 && b <= 4) return forms[1];
  return forms[2];
}

export const notesCountLabel = (n: number) =>
  n === 0 ? "Коробочка пуста" : `${n} ${plural(n, ["записка", "записки", "записок"])}`;
