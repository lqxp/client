<script setup lang="ts">
/**
 * One state of arrival or unlock (screenshot harness, development only): the
 * real screens over a seeded session and a worker that answers from a table.
 * `steps` are done one after the other: "#selector" is clicked,
 * "name=text" fills that field, "photo" chooses a picture.
 */
import { nextTick, onBeforeUnmount, onMounted, toRaw } from "vue";
import type { Snapshot } from "@/qxp2/protocol";
import { session } from "@/qxp2/store/session";
import AtNamePage from "@/shell/arrival/AtNamePage.vue";
import BusyCube from "@/shell/arrival/BusyCube.vue";
import { heldPassword } from "@/shell/arrival/arrival";
import { signupInvite, signupLink } from "@/shell/signupInvite";
import LockScreen from "@/shell/LockScreen.vue";
import OnboardingScreen from "@/shell/OnboardingScreen.vue";
import RecoverySetup from "@/shell/RecoverySetup.vue";
import UnreadableScreen from "@/shell/UnreadableScreen.vue";
import { NEVER, refuse, useFakeWorker, type Handlers } from "./fakeWorker";

export interface ArrivalShot {
  readonly show: "busy" | "onboarding" | "recovery" | "at" | "lock" | "damaged" | "newer" | "storage";
  readonly steps?: readonly string[];
  readonly vault?: Partial<Snapshot["vault"]>;
  readonly answers?: Handlers;
  readonly wiped?: boolean;
  readonly corrupted?: boolean;
  /** The words page of someone who has just signed up. */
  readonly held?: boolean;
  /** Opened by an invitation link. */
  readonly link?: "good" | "bad";
}

const props = defineProps<{ shot: ArrivalShot }>();
const WORDS = "harbor velvet copper ginger lunar meadow pencil anchor timber violin orange castle rocket winter saddle marble bridge candle forest pepper island ladder mirror sunset".split(" ");

// Said before the first step, so that nothing is measured half-way.
document.documentElement.dataset["steps"] = "running";
const raw = toRaw(session.state);
const before = { snapshot: raw.snapshot, wiped: raw.wiped, stateCorrupted: raw.stateCorrupted };
const account = "a".repeat(32);
const snapshot = { ...raw.snapshot, vault: { ...raw.snapshot.vault, account, accounts: [{ id: account, label: null, protected: true, createdMs: 1 }], ...props.shot.vault } };
Object.assign(raw, { snapshot, wiped: props.shot.wiped ?? false, stateCorrupted: props.shot.corrupted ?? false });
signupLink.value = props.shot.link ?? "";
signupInvite.value = props.shot.link === "good" ? "A".repeat(43) : "";
heldPassword.keep(props.shot.held ? "chosen a moment ago" : "");
useFakeWorker({
  snapshot,
  "recovery.generate": { words: WORDS, confirm: [4, 11, 17] },
  "recovery.check": true,
  "recovery.confirm": snapshot,
  "account.register": NEVER,
  "account.login": refuse("credentials"),
  "vault.unlockPassphrase": { outcome: "wrong", snapshot },
  "vault.unlockWebAuthn": NEVER,
  ...props.shot.answers,
});
// The capture page has no system file window: the download is always the plain one.
Reflect.set(window, "showSaveFilePicker", undefined);
const names = { check: (name: string) => Promise.resolve(name === "lea" ? ("taken" as const) : name === "qxchat" ? ("reserved" as const) : ("free" as const)), claim: () => Promise.resolve() };

onBeforeUnmount(() => {
  delete document.documentElement.dataset["steps"];
  Object.assign(raw, before);
  heldPassword.drop();
  signupInvite.value = "";
});

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** A picture made here: no file of a person in the repository. */
async function photo(): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d");
  if (g) {
    const sky = g.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, "#f7b267");
    sky.addColorStop(1, "#6b4e9b");
    g.fillStyle = sky;
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = "#ffe9c7";
    g.beginPath();
    g.arc(330, 190, 70, 0, Math.PI * 2);
    g.fill();
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done));
  return new File(blob ? [blob] : [], "photo.png", { type: "image/png" });
}

/** The page that goes has left the DOM: until then it would take the next press for itself. */
async function gone(): Promise<void> {
  do await wait(150);
  while (document.querySelector('[class*="-leave-"]'));
}

async function step(what: string): Promise<void> {
  const at = what.indexOf("=");
  if (what === "photo") {
    const input = document.querySelector<HTMLInputElement>("[data-avatar-input]");
    const files = new DataTransfer();
    files.items.add(await photo());
    if (input) input.files = files.files;
    input?.dispatchEvent(new Event("change"));
    await wait(400);
  } else if (at > 0 && !what.startsWith("[")) {
    const input = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${what.slice(0, at)}"]`);
    if (input) input.value = what.slice(at + 1);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  } else {
    document.querySelector<HTMLElement>(what)?.click();
    await gone();
  }
  await nextTick();
}

onMounted(async () => {
  await wait(50);
  for (const what of props.shot.steps ?? []) await step(what);
  // Work that lasts shows the cube after 0.3 s.
  if (props.shot.steps) await wait(350);
  await gone();
  document.documentElement.dataset["steps"] = "done";
});
</script>

<template>
  <div class="shell arrival-shots">
    <BusyCube v-if="props.shot.show === 'busy'" />
    <OnboardingScreen v-else-if="props.shot.show === 'onboarding'" />
    <RecoverySetup v-else-if="props.shot.show === 'recovery'" />
    <div v-else-if="props.shot.show === 'at'" class="arrival-stack"><AtNamePage :names="names" /></div>
    <LockScreen v-else-if="props.shot.show === 'lock'" />
    <UnreadableScreen v-else :why="props.shot.show" />
  </div>
</template>

<style>
@layer components {
  .arrival-shots {
    display: flex;
    flex-direction: column;
    block-size: var(--app-viewport-height, 100dvh);
    background: var(--c-surface);
  }
}
</style>
