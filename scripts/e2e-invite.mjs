/**
 * Sign-up with a personal invitation, run by e2e-chatlist.mjs with
 * QXP_E2E_ONLY=invite on its real server and browser: the operator closes
 * sign-ups to invitations and draws two; a link opened in a new browser
 * leads from the first page to the chats; the same link used again is
 * refused, and a second one, pasted, goes on without anything typed again.
 * The token never shows in the address, the history, the stores, a request
 * or the console.
 */
import { saveWords, signIn, signUp } from "./e2e-arrival.mjs";

export async function inviteScenario({ admin, open, origin, tag, check, audit }) {
  await admin("PUT", "/admin/v1/registration", { mode: "invite" });
  const { invites } = await admin("POST", "/admin/v1/invites", { count: 2, days: 7 });
  const [first, second] = invites;
  const link = (token) => `${origin}/app/signup#${token}`;
  const seen = [];
  const listen = (page) => {
    page.on("request", (r) => seen.push(r.url(), r.postData() ?? "", JSON.stringify(r.headers())));
    page.on("console", (m) => seen.push(m.text()));
    page.on("framenavigated", (f) => seen.push(`after ${f.url().replace(/\/signup#.*/, "/signup")}`));
  };
  const kept = (page) => page.evaluate(() => `${location.href} ${JSON.stringify(history.state)} ${JSON.stringify({ ...localStorage })} ${JSON.stringify({ ...sessionStorage })} ${document.documentElement.outerHTML}`);
  const chats = (page) => page.getByRole("button", { name: "New chat" }).waitFor({ timeout: 120000 });

  const ann = await open("ann", link(first));
  listen(ann);
  await ann.locator('[data-arrival="name"] #arrival-status.is-ok').waitFor({ timeout: 120000 });
  check("the link opens the sign-up with the invitation in hand", new URL(ann.url()).pathname === "/app/", ann.url().replace(first, "<token>"));
  check("the token is in no address, history, store or markup", !(await kept(ann)).includes(first));
  await signUp(ann, `ann${tag}`, "ann invited password", "Ann", { invited: true, visit: (page) => audit(ann, `invite: ${page}`) });
  await saveWords(ann, { visit: (page) => audit(ann, `invite: ${page}`) });
  await chats(ann);
  check("a personal invitation link leads from the first page to the chats", true);

  const ben = await open("ben", link(first));
  listen(ben);
  await signUp(ben, `ben${tag}`, "ben invited password", "Ben", { invited: true });
  const refusal = ben.locator('[data-arrival="invitation"] h1 [role=alert]');
  await refusal.waitFor({ timeout: 120000 });
  check("an invitation already used is refused, on the page that takes another", /no longer works/.test(await refusal.innerText()), await refusal.innerText());
  await ben.locator('[name="invitation"]').fill(`Join me: ${link(second)} see you`);
  await ben.locator("[data-arrival] [type=submit]").click();
  await ben.locator("[data-arrival-submit]").click({ timeout: 60000 });
  await saveWords(ben);
  await chats(ben);
  check("another one, pasted with a message around it, goes on without typing anything again", true);

  const back = await open("ann again", `${origin}/app/`);
  await signIn(back, `ann${tag}`, "ann invited password");
  await chats(back);
  check("the account made with the invitation logs in on another browser", true);
  check("the token reached no request in the clear and no console", !seen.some((s) => s.includes(first) || s.includes(second)));
}
