export function normalizeEmail(value: unknown): string | null {
  const v = String(value ?? "").trim().toLowerCase().slice(0, 200);
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,24}$/.test(v) ? v : null;
}
