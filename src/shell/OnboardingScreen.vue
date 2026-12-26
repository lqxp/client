<script setup lang="ts">
/**
 * Arrival (the pile): the welcome page, then one sheet per question. Create an
 * account (invitation, login and shown name, password, picture), log in, or come back
 * with the 24 words and a new password.
 * Passwords and words never leave the device (OPAQUE runs in the worker); a
 * page leaves the DOM with what was typed in it.
 */
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { session } from "@/qxp2/store/session";
import { avatars, avatarUrl } from "@/qxp2/store/avatars";
import { errorCode } from "@/qxp2/client";
import { AvatarImageError, encodeAvatar } from "@/features/profile/avatarImage";
import { errorText } from "@/shell/errors";
import { MIN_PASSWORD, WORD_COUNT, plainWords, problemText, problems, wordsIn, type Field, type Values } from "@/shell/formRules";
import BusyCube from "@/shell/arrival/BusyCube.vue";
import PilePage from "@/shell/arrival/PilePage.vue";
import PileWay from "@/shell/arrival/PileWay.vue";
import OtherAccounts from "@/shell/arrival/OtherAccounts.vue";
import { inviteBytes, readSignupInvite, signupInvite, signupLink } from "@/shell/signupInvite";
import { heldPassword, photoFailed, startAtWords, useSlow } from "@/shell/arrival/arrival";
import NoticeCard from "@/shell/NoticeCard.vue";
import BigField from "@/ui/BigField.vue";
import Button from "@/ui/m3/Button.vue";
import { key } from "@/ui/icons/symbols";

const PAGES = ["welcome", "invitation", "name", "password", "photo", "login", "words", "newPassword"] as const;
type Page = (typeof PAGES)[number];
const BACK: Readonly<Record<Page, Page>> = { welcome: "welcome", invitation: "welcome", name: "welcome", password: "name", photo: "password", login: "welcome", words: "login", newPassword: "words" };

const { t } = useI18n();

// After a corrupted state was set aside, the recovery words also bring back the account backup.
// An invitation link leads straight to the sign-up.
const page = ref<Page>(session.state.stateCorrupted || startAtWords.value ? "words" : signupLink.value === "good" ? "name" : signupLink.value === "bad" ? "invitation" : "welcome");
const login = ref("");
const displayName = ref("");
const password = ref("");
const confirm = ref("");
const typedWords = ref("");
const words = computed(() => plainWords(typedWords.value));
const photo = ref<{ bytes: Uint8Array; url: string } | null>(null);
const busy = ref(false);
const slow = useSlow(busy);
/** How the next change of page moves (ui/motion/pile.css): a sheet comes, goes back, leaves for the cube, or comes back from it. */
const move = ref("pile-next");
watch(slow, (on) => (move.value = on ? "pile-away" : "pile-return"), { flush: "sync" });
/** What the last try of this page was refused for; gone at the next change. */
const refused = ref(page.value === "invitation" ? t("shell.arrival.invBad") : "");
/** That refusal is about what is in the fields, not about the network. */
const blamed = ref(page.value === "invitation");
signupLink.value = "";
startAtWords.value = false;
const pasted = ref("");
/** This server has refused a sign-up without a good invitation: going on without one is no longer offered. */
const needed = ref(false);
/** The invitation the server refused, and the text of the field when it said that sign-ups are closed: the same stays refused. */
const dead = ref("");
const closedAt = ref<string | null>(null);
/** The login the server already has: the same one stays refused. */
const taken = ref("");
/** The button was pressed with something missing: the page says what. */
const pressed = ref(false);
const isTaken = computed(() => taken.value !== "" && taken.value === login.value.trim());
const isClosed = computed(() => closedAt.value === pasted.value);
const stack = useTemplateRef<HTMLElement>("stack");
const files = useTemplateRef<HTMLInputElement>("files");

/** The rules of each page, on its own fields. */
const values = computed<Values | null>(() => {
  const pair = { password: password.value, confirm: confirm.value, newPassword: true };
  if (page.value === "name") return { ...pair, login: login.value, password: "-".repeat(MIN_PASSWORD), confirm: "-".repeat(MIN_PASSWORD) };
  if (page.value === "password" || page.value === "newPassword") return pair;
  if (page.value === "login") return { login: login.value, password: password.value, newPassword: false };
  if (page.value === "words") return { login: login.value, words: words.value, password: "-", newPassword: false };
  return null;
});
type Missing = Field | "displayName" | "invitation" | null;
const problem = computed<{ field: Missing; text: string }>(() => {
  const first = values.value ? problems(values.value)[0] : undefined;
  if (first) return { field: first.field, text: problemText(t, first) };
  if (page.value === "invitation") {
    const token = readSignupInvite(pasted.value);
    if (isClosed.value) return { field: "invitation", text: t("shell.arrival.invClosed") };
    if (!token) return { field: "invitation", text: t(pasted.value.trim() ? "shell.arrival.invBad" : "shell.arrival.invNeeded") };
    if (token === dead.value) return { field: "invitation", text: t("shell.arrival.invDead") };
  }
  if (page.value === "name" && isTaken.value) return { field: "login", text: t("shell.arrival.taken") };
  if (page.value === "name" && !displayName.value.trim()) return { field: "displayName", text: t("shell.arrival.nameMissing") };
  if (page.value === "words" && wordsBad.value) return { field: "words", text: t("shell.arrival.badWord") };
  return { field: null, text: "" };
});

const wordCount = computed(() => wordsIn(words.value));
const wordsBad = ref(false);
// A mistyped word is caught here, before any network round trip.
watch(words, async (typed) => {
  wordsBad.value = false;
  if (wordCount.value !== WORD_COUNT) return;
  const good = await session.recovery.check(typed).catch(() => true);
  if (typed === words.value) wordsBad.value = !good;
});

/** What turns the sheet red and takes the place of its title. */
const wrong = computed<string>(() => {
  if (refused.value) return refused.value;
  const { field, text } = problem.value;
  const typed = pasted.value.trim();
  if (page.value === "invitation" && field && (pressed.value || isClosed.value || typed.length > 20 || (needed.value && !typed))) return text;
  if (page.value === "name" && isTaken.value) return text;
  if (page.value === "words" && field === "words" && wordsBad.value) return text;
  // Not while the second one is still being typed.
  if (field === "confirm" && (pressed.value || confirm.value.length >= password.value.length)) return text;
  return "";
});
/** The quiet line under the fields: a rule being typed towards, or what is missing. */
const status = computed<{ ok: boolean; text: string }>(() => {
  const { field, text } = problem.value;
  if (page.value === "password" || page.value === "newPassword") return { ok: password.value.length >= MIN_PASSWORD, text: t("shell.onboarding.err.password", { count: String(MIN_PASSWORD) }) };
  if (field && !wrong.value && (pressed.value || (page.value === "name" && /\S\s+\S/.test(login.value)))) return { ok: false, text };
  return page.value === "name" && signupInvite.value ? { ok: true, text: t("shell.arrival.invReady") } : { ok: false, text: "" };
});
/** The field at fault, or the one still missing once the button was pressed. */
const toneOf = (field: Missing): "" | "no" => (blamed.value || (!refused.value && problem.value.field === field && (wrong.value || pressed.value || (status.value.text !== "" && !status.value.ok && page.value === "name"))) ? "no" : "");
/** What a field is described by: the error in the title, else the line under the fields. */
const says = computed(() => (wrong.value ? "arrival-title" : "arrival-status"));
/** The answered sheets above the page. */
const above = computed(() => ({ name: displayName.value.trim(), login: login.value.trim() }));
watch([login, displayName, password, confirm, words, pasted], () => {
  refused.value = "";
  blamed.value = pressed.value = false;
});

function go(next: Page): void {
  move.value = PAGES.indexOf(next) < PAGES.indexOf(page.value) ? "pile-back" : "pile-next";
  page.value = next;
  refused.value = "";
  blamed.value = false;
  pressed.value = false;
  if (next === "welcome") pasted.value = password.value = confirm.value = typedWords.value = "";
}

/** The first page of a sign-up: the invitation, unless it is in hand. */
const begin = (): void => open(signupInvite.value ? "name" : "invitation");

/** On with the sign-up: what was filled in before a refusal is not asked again. */
const onward = (): void => go(login.value && displayName.value && password.value ? "photo" : "name");

/** "Log in" and "Create an account" ask for other passwords: none is carried from one to the other. */
function open(next: Page): void {
  password.value = confirm.value = "";
  go(next);
}

const NAMES: Readonly<Record<string, string>> = { login: "login", words: "recoveryWords", password: "password", confirm: "confirm", displayName: "displayName", invitation: "invitation" };

async function submit(): Promise<void> {
  if (busy.value) return;
  const { field } = problem.value;
  if (field) {
    pressed.value = true;
    await nextTick();
    stack.value?.querySelector<HTMLElement>(`[name="${NAMES[field] ?? ""}"]`)?.focus();
    return;
  }
  if (page.value === "invitation") {
    signupInvite.value = readSignupInvite(pasted.value);
    onward();
  } else if (page.value === "name") go("password");
  else if (page.value === "password") go("photo");
  else if (page.value === "photo") void create();
  else if (page.value === "login") void logIn();
  else if (page.value === "words") {
    password.value = confirm.value = "";
    go("newPassword");
  } else if (page.value === "newPassword") void recover();
}

/** One request; `failed` says where its refusal is shown. */
async function run(task: () => Promise<unknown>, failed: (code: ReturnType<typeof errorCode>) => void): Promise<void> {
  busy.value = true;
  refused.value = "";
  blamed.value = false;
  try {
    await task();
    password.value = confirm.value = typedWords.value = pasted.value = "";
  } catch (err) {
    failed(errorCode(err));
  } finally {
    busy.value = false;
  }
}

const create = (): Promise<void> => {
  const picture = photo.value?.bytes;
  heldPassword.keep(password.value);
  photoFailed.value = false;
  return run(
    async () => {
      await session.register(login.value.trim(), password.value, displayName.value.trim(), inviteBytes(signupInvite.value));
      signupInvite.value = "";
      if (!session.state.snapshot.recoveryRequired) heldPassword.drop();
      if (picture) await avatars.set(picture).catch(() => (photoFailed.value = true));
    },
    (code) => {
      heldPassword.drop();
      if (code === "conflict") {
        taken.value = login.value.trim();
        go("name");
      } else if (code === "unauthorized") {
        // Used, expired and unknown are one answer of the server.
        dead.value = signupInvite.value;
        if (dead.value && readSignupInvite(pasted.value) !== dead.value) pasted.value = dead.value;
        signupInvite.value = "";
        needed.value = true;
        go("invitation");
      } else if (code === "unsupported") {
        closedAt.value = pasted.value;
        go("invitation");
      }
      else refused.value = errorText(t, code);
    }
  );
};

const logIn = (): Promise<void> =>
  run(
    () => session.login(login.value.trim(), password.value),
    (code) => {
      blamed.value = code === "credentials";
      refused.value = blamed.value ? t("shell.arrival.badLogin") : errorText(t, code);
    }
  );

const recover = (): Promise<void> => {
  const { account } = session.state.snapshot.vault;
  return run(
    () => session.recovery.login(account, login.value.trim(), words.value, password.value),
    (code) => {
      if (code === "credentials") go("words");
      blamed.value = code === "credentials";
      refused.value = blamed.value ? t("shell.arrival.badPair") : errorText(t, code);
    }
  );
};

function dropPhoto(): void {
  if (photo.value) URL.revokeObjectURL(photo.value.url);
  photo.value = null;
}
onBeforeUnmount(dropPhoto);

const choose = (): void => {
  if (!busy.value) files.value?.click();
};

async function picked(event: Event): Promise<void> {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  const file = target.files?.[0];
  target.value = "";
  if (!file) return;
  refused.value = "";
  try {
    const bytes = await encodeAvatar(file);
    dropPhoto();
    photo.value = { bytes, url: avatarUrl(bytes) };
  } catch (err) {
    refused.value = t(`shell.avatar.error.${err instanceof AvatarImageError ? err.reason : "unreadable"}`);
  }
}

function afterWipe(next: Page): void {
  session.dismissWiped();
  open(next);
}
</script>

<template>
  <div ref="stack" class="arrival-stack">
    <Transition :name="move">
      <BusyCube v-if="slow" key="busy" :label="t(page === 'photo' ? 'shell.arrival.creating' : 'shell.arrival.entering')" />
      <PilePage v-else-if="session.state.wiped" key="wiped" :title="t('shell.lock.wiped')" title-id="wiped-title" ground="slate" data-wiped @submit="afterWipe('login')">
        <template #main><button class="pile__main" type="submit">{{ t("shell.onboarding.submit.login") }}</button></template>
        <template #ways>
          <PileWay ground="gold" :icon="key" @click="afterWipe('words')">{{ t("shell.arrival.forgot") }}</PileWay>
          <OtherAccounts :allow-add="false" way />
        </template>
      </PilePage>

      <PilePage v-else-if="page === 'welcome'" key="welcome" title="QxChat" kind="welcome" ground="blue" focus="none" data-arrival="welcome">
        <template #ways>
          <PileWay ground="ink" class="pile__way--create" data-arrival-create @click="begin">{{ t("shell.arrival.create") }}</PileWay>
          <PileWay ground="slate" class="pile__way--have" data-arrival-login @click="open('login')">{{ t("shell.arrival.haveAccount") }}</PileWay>
          <OtherAccounts :allow-add="false" way />
        </template>
      </PilePage>

      <PilePage v-else-if="page === 'invitation'" key="invitation" :title="t('shell.arrival.invTitle')" ground="olive" above="blue" focus="field" :error="wrong" data-arrival="invitation" @back="go(isClosed ? 'photo' : 'welcome')" @submit="submit">
        <BigField v-model="pasted" area :label="t('shell.arrival.invField')" name="invitation" autocomplete="off" :maxlength="1024" :tone="toneOf('invitation')" :describedby="says" />
        <template #main><button class="pile__main" type="submit" :aria-disabled="problem.field !== null">{{ t("shell.recovery.next") }}</button></template>
        <template #ways><PileWay v-if="!needed && !isClosed" ground="slate" data-arrival-no-invitation @click="onward">{{ t("shell.arrival.invNone") }}</PileWay></template>
      </PilePage>

      <PilePage v-else-if="page === 'name'" key="name" :title="t('shell.arrival.who')" ground="green" above="blue" focus="field" :error="wrong" :status="status.text" :ok="status.ok" data-arrival="name" @back="go(BACK.name)" @submit="submit">
        <BigField v-model="login" :label="t('shell.arrival.login')" :hint="t('shell.arrival.loginHint')" name="login" autocomplete="username" :maxlength="64" :tone="toneOf('login')" :describedby="says" />
        <BigField v-model="displayName" :label="t('shell.arrival.friendName')" name="displayName" autocomplete="nickname" :maxlength="64" :tone="toneOf('displayName')" :describedby="says" />
        <template #main><button class="pile__main" type="submit" :aria-disabled="problem.field !== null">{{ t("shell.recovery.next") }}</button></template>
        <!-- It may be theirs: the account was made and the answer lost. -->
        <template #ways><PileWay v-if="isTaken" ground="slate" data-arrival-mine @click="open('login')">{{ t("shell.onboarding.submit.login") }}</PileWay></template>
      </PilePage>

      <PilePage v-else-if="page === 'password' || page === 'newPassword'" :key="page" :title="t(page === 'password' ? 'shell.arrival.password' : 'shell.arrival.newPassword')" ground="slate" above="blue" v-bind="page === 'password' ? above : {}" focus="field" :error="wrong" :status="status.text" :ok="status.ok" :data-arrival="page" @back="go(BACK[page])" @submit="submit">
        <BigField v-model="password" :label="t('qxp2.auth.password')" type="password" name="password" autocomplete="new-password" :maxlength="1024" :tone="toneOf('password')" :describedby="says" />
        <BigField v-model="confirm" :label="t('shell.arrival.again')" type="password" name="confirm" autocomplete="new-password" :maxlength="1024" :tone="toneOf('confirm')" :describedby="says" />
        <template #main><button class="pile__main" type="submit" :aria-disabled="problem.field !== null || busy" :aria-busy="busy">{{ t(page === "password" ? "shell.recovery.next" : "shell.onboarding.submit.recover") }}</button></template>
      </PilePage>

      <PilePage v-else-if="page === 'photo'" key="photo" :title="t('shell.arrival.photo')" kind="photo" ground="olive" above="blue" v-bind="above" :dots="password.length" :error="wrong" data-arrival="photo" @back="go(BACK.photo)" @submit="submit">
        <template #picture>
          <span class="pile__initial" aria-hidden="true" :data-photo="photo ? 'image' : 'initials'">{{ [...displayName.trim()][0]?.toUpperCase() }}</span>
          <img v-if="photo" :key="photo.url" :src="photo.url" alt="" />
        </template>
        <template #main>
          <input ref="files" class="m3-visually-hidden" type="file" accept="image/*" tabindex="-1" aria-hidden="true" data-avatar-input @change="picked" />
          <button v-if="photo" class="pile__main" type="submit" :aria-disabled="busy" :aria-busy="busy" data-arrival-submit>{{ t("shell.onboarding.submit.register") }}</button>
          <button v-else class="pile__main" type="button" :aria-disabled="busy" @click="choose">{{ t("shell.avatar.choose") }}</button>
          <button v-if="photo" class="pile__link" type="button" :aria-disabled="busy" @click="choose">{{ t("shell.arrival.changePhoto") }}</button>
          <button v-else class="pile__link" type="submit" :aria-disabled="busy" :aria-busy="busy" data-arrival-submit>{{ t("shell.arrival.skipPhoto") }}</button>
        </template>
      </PilePage>

      <PilePage v-else-if="page === 'login'" key="login" :title="t('shell.arrival.signIn')" ground="slate" above="blue" focus="field" :error="wrong" :status="status.text" data-arrival="login" @back="go(BACK.login)" @submit="submit">
        <BigField v-model="login" :label="t('qxp2.auth.login')" name="login" autocomplete="username" :maxlength="64" :tone="toneOf('login')" :describedby="says" />
        <BigField v-model="password" :label="t('qxp2.auth.password')" type="password" name="password" autocomplete="current-password" :maxlength="1024" :tone="toneOf('password')" :describedby="says" />
        <template #main><button class="pile__main" type="submit" :aria-disabled="busy" :aria-busy="busy">{{ t("shell.onboarding.submit.login") }}</button></template>
        <template #ways><PileWay ground="gold" :icon="key" data-arrival-forgot @click="open('words')">{{ t("shell.arrival.forgot") }}</PileWay></template>
      </PilePage>

      <PilePage v-else key="words" :title="t('shell.arrival.recovery')" kind="short" ground="gold" above="blue" focus="field" :error="wrong" :status="status.text" data-arrival="words" @back="go(BACK.words)" @submit="submit">
        <NoticeCard v-if="session.state.stateCorrupted" tone="alarm" role="alert" :title="t('shell.stateCorrupted.title')" data-state-corrupted>
          <p>{{ t("shell.stateCorrupted.body") }}</p>
          <template #actions><Button variant="text" @click="session.dismissStateCorrupted()">{{ t("shell.ok") }}</Button></template>
        </NoticeCard>
        <BigField v-model="login" :label="t('qxp2.auth.login')" name="login" autocomplete="username" :maxlength="64" :tone="toneOf('login')" :describedby="says" />
        <BigField v-model="typedWords" area :class="{ 'is-long': wordCount > 20 }" :label="t('shell.arrival.words')" :count="t('shell.arrival.wordCount', { count: String(wordCount) })" name="recoveryWords" autocomplete="off" :maxlength="1024" :tone="toneOf('words')" :describedby="wrong || status.text ? says : 'arrival-count'" />
        <template #main><button class="pile__main" type="submit" :aria-disabled="problem.field !== null">{{ t("shell.recovery.next") }}</button></template>
      </PilePage>
    </Transition>
  </div>
</template>
