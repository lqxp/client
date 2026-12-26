// Test-only: the minimal DOM surface `vue` touches at import time, on top of
// ../test-shim. No production code may import it.
const doc: unknown = Reflect.get(globalThis, "document");
if (doc !== null && typeof doc === "object" && !Reflect.get(doc, "createElement")) {
  Reflect.set(doc, "createElement", () => ({ content: {}, setAttribute() {}, style: {} }));
}
