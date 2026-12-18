function escapeCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv<T extends Record<string, unknown>>(rows: T[], columns: (keyof T & string)[]) {
  const header = columns.join(",");
  const lines = rows.map((r) => columns.map((c) => escapeCell(r[c])).join(","));
  return [header, ...lines].join("\n") + "\n";
}

export function kurusToTl(kurus: number): string {
  return (kurus / 100).toFixed(2);
}
