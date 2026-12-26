export function initialsOf(name: string): string {
  const clean = String(name || "").trim();
  const parts = clean.split(/[\s\-_]+/).filter(Boolean).slice(0, 2);
  const [first, second] = parts;
  if (first && second) return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase() || "?";
}
