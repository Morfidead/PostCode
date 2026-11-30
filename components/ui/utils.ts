export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium" }).format(date);
}

export function formatMoney(kopecks: string | number | null | undefined): string {
  if (kopecks === null || kopecks === undefined) return "—";
  const str = String(kopecks);
  if (!/^-?\d+$/.test(str)) return "—";
  const amount = BigInt(str);
  const sign = amount < 0n ? "-" : "";
  const abs = amount < 0n ? -amount : amount;
  const rubles = new Intl.NumberFormat("ru-RU").format(abs / 100n);
  const cents = String(abs % 100n).padStart(2, "0");
  return `${sign}${rubles},${cents} ₽`;
}

export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}
