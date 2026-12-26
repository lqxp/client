import { describe, expect, test } from "bun:test";
import { loadAllLocales, translateIn } from "@/composables/useI18n";

await loadAllLocales();

const newMessages = (locale: string, count: number) => translateIn(locale, "shell.conversation.newMessages", { count: String(count) });

describe("Polish plural forms (CLDR one, few, many, other)", () => {
  const cases: [number, string][] = [
    [1, "1 nowa wiadomość"],
    [2, "2 nowe wiadomości"],
    [4, "4 nowe wiadomości"],
    [5, "5 nowych wiadomości"],
    [12, "12 nowych wiadomości"],
    [14, "14 nowych wiadomości"],
    [22, "22 nowe wiadomości"],
    [25, "25 nowych wiadomości"],
    [0, "0 nowych wiadomości"],
    [101, "101 nowych wiadomości"],
    [102, "102 nowe wiadomości"],
    [111, "111 nowych wiadomości"],
    [1.5, "1,5 nowej wiadomości"]
  ];
  for (const [count, text] of cases) {
    test(`${count}`, () => expect(newMessages("pl", count)).toBe(text));
  }

  test("other plural texts follow the same rule", () => {
    expect(translateIn("pl", "shell.message.replies", { count: "1" })).toBe("1 odpowiedź");
    expect(translateIn("pl", "shell.message.replies", { count: "3" })).toBe("3 odpowiedzi");
    expect(translateIn("pl", "shell.vault.eraseAfter", { count: "5" })).toBe("Po 5 błędnych próbach");
    expect(translateIn("pl", "shell.network.pending", { count: "2" })).toBe("2 wiadomości czekają na wysłanie.");
    expect(translateIn("pl", "shell.network.pending", { count: "5" })).toBe("5 wiadomości czeka na wysłanie.");
    expect(translateIn("pl", "shell.onboarding.passwordRule", { count: "10" })).toBe("Co najmniej 10 znaków. Najlepsza jest długa fraza.");
  });

  test("the count is written with the locale's number format", () => {
    expect(newMessages("pl", 12345)).toBe("12 345 nowych wiadomości");
  });
});

describe("plural forms of the other locales", () => {
  test("one and other", () => {
    expect(newMessages("en", 1)).toBe("1 new message");
    expect(newMessages("en", 2)).toBe("2 new messages");
    expect(newMessages("fr", 0)).toBe("0 nouveau message");
    expect(newMessages("fr", 2)).toBe("2 nouveaux messages");
    expect(newMessages("es", 1)).toBe("1 mensaje nuevo");
    expect(translateIn("ru", "shell.vault.eraseAfter", { count: "21" })).toBe("После 21 неверной попытки");
    expect(translateIn("ru", "shell.vault.eraseAfter", { count: "5" })).toBe("После 5 неверных попыток");
  });

  test("French and Spanish use the many form for exact millions", () => {
    expect(newMessages("fr", 1_000_000)).toBe("1 000 000 de nouveaux messages");
    expect(newMessages("es", 1_000_000)).toBe("1.000.000 de mensajes nuevos");
  });

  test("a plain text ignores the count's plural category", () => {
    expect(translateIn("pl", "shell.recovery.wordsHint", { count: "3" })).toBe("24 słowa oddzielone spacjami (na razie 3).");
  });

  test("a locale without the key falls back to English", () => {
    expect(translateIn("xx", "shell.message.replies", { count: "1" })).toBe("1 reply");
  });
});

test("only English is in the start bundle; another language is a chunk of its own", async () => {
  const source = await Bun.file(new URL("./useI18n.ts", import.meta.url).pathname).text();
  expect([...source.matchAll(/^import \w+ from "@\/i18n\/(\w+)\.json";/gm)].map((m) => m[1])).toEqual(["en"]);
});
