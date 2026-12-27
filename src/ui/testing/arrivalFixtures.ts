/** Every state of arrival and unlock, for the capture page and screens.browser.test.ts. */
import { defineAsyncComponent, h, type VNode } from "vue";
import type { ArrivalShot } from "./ArrivalShots.vue";

const ArrivalShots = defineAsyncComponent(() => import("./ArrivalShots.vue"));
const shot = (of: ArrivalShot) => (): VNode => h(ArrivalShots, { shot: of });

const SUBMIT = "[type=submit]";
const FIELDS = ["login=lea.m", "displayName=Léa"];
const SECRET = ["password=correct horse battery", "confirm=correct horse battery"];
const OPEN = ["[data-arrival-create]", "[data-arrival-no-invitation]"];
const NAME = [...OPEN, ...FIELDS];
const PASSWORD = [...NAME, SUBMIT, ...SECRET];
const PHOTO = [...PASSWORD, SUBMIT];
const LOGIN = ["[data-arrival-login]", "login=lea.m", "password=correct horse"];
const WORDS = "harbor velvet copper ginger lunar meadow pencil anchor timber violin orange castle rocket winter saddle marble bridge candle forest pepper island ladder mirror sunset";
const RECOVER = ["[data-arrival-login]", "[data-arrival-forgot]", "login=lea.m"];
const PASSKEY = { credentialId: new Uint8Array([1]), prfSalt: new Uint8Array(32) };
const LOCKED = { locked: true, passphrase: true, webauthn: PASSKEY };

export const ARRIVAL_SCREENS = {
  "arrival-loading": shot({ show: "busy" }),
  onboarding: shot({ show: "onboarding" }),
  "arrival-name": shot({ show: "onboarding", steps: OPEN }),
  "arrival-name-invited": shot({ show: "onboarding", link: "good" }),
  "arrival-invitation": shot({ show: "onboarding", steps: ["[data-arrival-create]"] }),
  "arrival-invitation-bad": shot({ show: "onboarding", link: "bad" }),
  "arrival-invitation-dead": shot({ show: "onboarding", link: "good", steps: [...FIELDS, SUBMIT, ...SECRET, SUBMIT, SUBMIT], answers: { "account.register": { refuse: "unauthorized" } } }),
  "arrival-invitation-needed": shot({ show: "onboarding", steps: [...PHOTO, SUBMIT], answers: { "account.register": { refuse: "unauthorized" } } }),
  "arrival-closed": shot({ show: "onboarding", steps: [...PHOTO, SUBMIT], answers: { "account.register": { refuse: "unsupported" } } }),
  "arrival-name-ok": shot({ show: "onboarding", steps: NAME }),
  "arrival-name-taken": shot({ show: "onboarding", steps: [...PHOTO, SUBMIT], answers: { "account.register": { refuse: "conflict" } } }),
  "arrival-password": shot({ show: "onboarding", steps: [...NAME, SUBMIT] }),
  "arrival-password-ok": shot({ show: "onboarding", steps: PASSWORD }),
  "arrival-password-differ": shot({ show: "onboarding", steps: [...NAME, SUBMIT, "password=correct horse battery", "confirm=correct horse batterie"] }),
  "arrival-photo": shot({ show: "onboarding", steps: PHOTO }),
  "arrival-photo-chosen": shot({ show: "onboarding", steps: [...PHOTO, "photo"] }),
  "arrival-creating-loading": shot({ show: "onboarding", steps: [...PHOTO, SUBMIT] }),
  "arrival-words": shot({ show: "recovery", held: true }),
  "arrival-words-saved": shot({ show: "recovery", held: true, steps: ["[data-recovery-save]"] }),
  "arrival-words-again": shot({ show: "recovery" }),
  "arrival-check": shot({ show: "recovery", held: true, steps: ["[data-recovery-written]", "recoveryWord0=lunar"] }),
  "arrival-check-wrong": shot({ show: "recovery", held: true, steps: ["[data-recovery-written]", "recoveryWord0=lunar", "recoveryWord1=castel", "recoveryWord2=candle", SUBMIT], answers: { "recovery.confirm": { refuse: "invalid" } } }),
  "arrival-at": shot({ show: "at" }),
  "arrival-at-free": shot({ show: "at", steps: ["atName=lea.m"] }),
  "arrival-at-short": shot({ show: "at", steps: ["atName=le"] }),
  "arrival-at-reserved": shot({ show: "at", steps: ["atName=qxchat"] }),
  "arrival-at-taken": shot({ show: "at", steps: ["atName=lea"] }),
  "arrival-login": shot({ show: "onboarding", steps: LOGIN }),
  "arrival-login-refused": shot({ show: "onboarding", steps: [...LOGIN, SUBMIT] }),
  "arrival-recover": shot({ show: "onboarding", steps: [...RECOVER, `recoveryWords=${WORDS.split(" ").slice(0, 17).join(" ")}`] }),
  "arrival-recover-bad": shot({ show: "onboarding", steps: [...RECOVER, `recoveryWords=${WORDS.replace("copper", "coper")}`], answers: { "recovery.check": false } }),
  "arrival-recover-pair": shot({ show: "onboarding", steps: [...RECOVER, `recoveryWords=${WORDS}`, SUBMIT, ...SECRET, SUBMIT], answers: { "recovery.login": { refuse: "credentials" } } }),
  "arrival-recover-copy": shot({ show: "onboarding", corrupted: true }),
  "arrival-new-password": shot({ show: "onboarding", steps: [...RECOVER, `recoveryWords=${WORDS}`, SUBMIT, "password=correct horse battery"] }),
  "lock-start": shot({ show: "lock", vault: LOCKED }),
  "lock-typed": shot({ show: "lock", vault: LOCKED, steps: ["unlockPassphrase=correct h"] }),
  "lock-wrong": shot({ show: "lock", vault: LOCKED, steps: ["unlockPassphrase=correct h", SUBMIT] }),
  "lock-last": shot({ show: "lock", vault: { ...LOCKED, maxFailures: 5, failures: 4 }, steps: ["unlockPassphrase=cor"] }),
  "lock-left": shot({ show: "lock", vault: { ...LOCKED, maxFailures: 5, failures: 2 } }),
  "lock-passkey": shot({ show: "lock", vault: { locked: true, webauthn: PASSKEY } }),
  "lock-wiped": shot({ show: "onboarding", wiped: true }),
  unreadable: shot({ show: "damaged" }),
  "unreadable-erase": shot({ show: "damaged", steps: ["[data-erase]"] }),
  "unreadable-newer": shot({ show: "newer" }),
  "unreadable-storage": shot({ show: "storage" }),
} satisfies Record<string, () => VNode>;
