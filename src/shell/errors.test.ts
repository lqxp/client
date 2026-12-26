import { describe, expect, test } from "bun:test";
import en from "@/i18n/en.json";
import fr from "@/i18n/fr.json";
import es from "@/i18n/es.json";
import pl from "@/i18n/pl.json";
import ru from "@/i18n/ru.json";
import { errorText } from "./errors";

const catalogs = { en, fr, es, pl, ru } as const;

function translator(catalog: unknown) {
  return (key: string): string => {
    let node: unknown = catalog;
    for (const part of key.split(".")) node = node !== null && typeof node === "object" ? Reflect.get(node, part) : undefined;
    return typeof node === "string" ? node : key;
  };
}

describe("refusal and session errors", () => {
  // `unauthorized` is also the refusal of an admin key: telling the user to
  // log in with their password there would name a wrong action. Only a lost
  // session (`notLoggedIn`) carries that advice, in every language.
  test("only a lost session is told to log in with the password", () => {
    for (const catalog of Object.values(catalogs)) {
      const t = translator(catalog);
      const generic = errorText(t, "unauthorized");
      const lost = errorText(t, "notLoggedIn");
      expect(lost).toBe(t("qxp2.errors.notLoggedIn"));
      expect(lost).not.toBe(generic);
      expect(generic).not.toMatch(/password|mot de passe|contraseña|hasłem|парол/);
      expect(lost).toMatch(/password|mot de passe|contraseña|hasłem|парол/);
      // A lost session is an expiry or a rotation on another device, not
      // necessarily an expiry alone.
      expect(lost).toMatch(/another device|autre appareil|otro dispositivo|innym urządzeniu|другом устройстве/);
    }
  });

  test("the devices hint promises only what holds, in every language", () => {
    for (const catalog of Object.values(catalogs)) {
      const t = translator(catalog);
      const hint = t("shell.devices.hint");
      expect(hint).not.toMatch(/nothing is lost|rien n'est perdu|no se pierde nada|nic nie zostaje utracone|ничего не теряется/);
      // What is kept is named: the household seat, the other devices and the
      // conversations — not an absolute "nothing is lost".
      expect(t("shell.devices.hint").length).toBeGreaterThan(80);
    }
  });
});
