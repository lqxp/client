// The way through the arrival pages, shared by the browser scenarios.
// It uses names and data attributes, so it works in every language.

/** Waits until this page of arrival is the only one left on screen. */
const at = (page, name) =>
  page.waitForFunction((n) => [...document.querySelectorAll("[data-arrival]")].map((e) => e.getAttribute("data-arrival")).join() === n, name, { timeout: 120000 });
const next = (page) => page.locator("[data-arrival] [type=submit]").click();

/** From the welcome page, or the page a link with an invitation opens (`invited`), to the 24 words. `visit(name)` is called on each page. */
export async function signUp(page, login, password, name, { visit = async () => {}, invited = false } = {}) {
  if (!invited) {
    await page.locator("[data-arrival-create]").click({ timeout: 120000 });
    await page.locator("[data-arrival-no-invitation]").click();
  }
  await at(page, "name");
  await visit("name");
  await page.locator('input[name="login"]').fill(login);
  await page.locator('input[name="displayName"]').fill(name);
  await next(page);
  await at(page, "password");
  await visit("password");
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirm"]').fill(password);
  await next(page);
  await at(page, "photo");
  await visit("photo");
  await page.locator("[data-arrival-submit]").click();
}

/** The 24 words, three of them typed back (once wrong first when `wrongFirst`), then the chats; resolves to the words. */
export async function saveWords(page, { wrongFirst = false, visit = async () => {} } = {}) {
  await page.locator("[data-recovery-words]").waitFor({ timeout: 120000 });
  const words = await page.locator("[data-recovery-words] li code").allInnerTexts();
  if (words.length !== 24) throw new Error(`${words.length} recovery words shown`);
  await visit("recovery words");
  await page.locator("[data-recovery-written]").click();
  await at(page, "check");
  await visit("recovery check");
  const fill = async (wrong) => {
    for (const input of await page.locator("input[data-recovery-position]").all()) {
      const position = Number(await input.getAttribute("data-recovery-position"));
      await input.fill(wrong ? (words[position] === "zoo" ? "abandon" : "zoo") : words[position].toUpperCase());
    }
    await page.locator("[data-recovery-confirm]").click();
  };
  if (wrongFirst) {
    await fill(true);
    await page.locator('#recovery-title [role="alert"]').waitFor({ timeout: 60000 });
  }
  await fill(false);
  return words;
}

/** Fills the login page and sends it. */
export async function signIn(page, login, password) {
  await page.locator("[data-arrival-login]").click({ timeout: 120000 });
  await at(page, "login");
  await page.locator('input[name="login"]').fill(login);
  await page.locator('input[name="password"]').fill(password);
  await next(page);
}

/** The recovery page, from the welcome page. */
export async function openRecovery(page) {
  await page.locator("[data-arrival-login]").click({ timeout: 120000 });
  await at(page, "login");
  await page.locator("[data-arrival-forgot]").click();
  await at(page, "words");
}

/** The new password of a recovery, once the words are in. */
export async function newPassword(page, password) {
  await next(page);
  await at(page, "newPassword");
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirm"]').fill(password);
  await next(page);
}
