export const DAYS = [
  { n: 1, letter: "M", name: "Monday" },
  { n: 2, letter: "T", name: "Tuesday" },
  { n: 3, letter: "W", name: "Wednesday" },
  { n: 4, letter: "T", name: "Thursday" },
  { n: 5, letter: "F", name: "Friday" },
  { n: 6, letter: "S", name: "Saturday" },
  { n: 7, letter: "S", name: "Sunday" },
];

/** "Every day", "Every day except Sunday", "Mon to Sat" or a list. */
export function describeDays(days: number[]): string {
  const sorted = [...days].sort();
  if (sorted.length === 7) return "Every day";
  if (sorted.length === 6) return `Every day except ${DAYS.find((d) => !sorted.includes(d.n))!.name}`;
  if (!sorted.length) return "No days selected";
  const contiguous = sorted.every((d, i) => i === 0 || d === sorted[i - 1]! + 1);
  const short = (n: number) => DAYS[n - 1]!.name.slice(0, 3);
  return contiguous && sorted.length > 2 ? `${short(sorted[0]!)} to ${short(sorted.at(-1)!)}` : sorted.map(short).join(", ");
}

