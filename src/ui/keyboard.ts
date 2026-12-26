/** The on-screen keyboard took its room: the error and the button that go with the field in use come into view, and above all the field. */
export function revealField(): void {
  const field = document.activeElement;
  if (!field?.matches("input, textarea")) return;
  for (const part of field.closest("form")?.querySelectorAll("[role=alert], [type=submit]") ?? []) part.scrollIntoView({ block: "nearest" });
  field.scrollIntoView({ block: "nearest" });
}
