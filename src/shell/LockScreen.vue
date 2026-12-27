<script setup lang="ts">
/**
 * The current account's vault is closed (S/lock-v7): the person's picture, or
 * one plain blue the same for everybody, and a panel at its foot where the
 * passphrase or the passkey opens it. A refusal turns the whole panel red.
 * Nothing of the account runs or shows while locked. Attempt limits are
 * enforced by this app only. `preview`: the same, small and inert, for the settings.
 */
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { webauthnAvailable, WebAuthnError } from "@/qxp2/webauthn";
import { loadLockPicture, lockPicture } from "@/qxp2/lockPicture";
import { panelOf } from "@/design/chatColour";
import { calls } from "@/features/calls/callStore";
import { startAtWords } from "@/shell/arrival/arrival";
import OtherAccounts from "@/shell/arrival/OtherAccounts.vue";
import BigField from "@/ui/BigField.vue";
import CubeSpot from "@/ui/CubeSpot.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { cube } from "@/ui/cubeStage";
import { arrowBack, devices, error as errorIcon, fingerprint, key, lock, person } from "@/ui/icons/symbols";

const props = defineProps<{ preview?: boolean }>();
const { t } = useI18n();
const vault = computed(() => session.state.snapshot.vault);
const passphrase = ref("");
const trying = ref<"" | "passphrase" | "passkey">("");
const wrong = ref<"" | "passphrase" | "passkey">("");
const error = ref("");
const forgotten = ref(false);
const field = useTemplateRef<InstanceType<typeof BigField>>("field");
const heading = useTemplateRef<HTMLElement>("heading");

if (!props.preview) void loadLockPicture();
onMounted(() => {
  if (!props.preview) (field.value ?? heading.value)?.focus();
});

watch(passphrase, (now) => {
  // Emptied by the page after a refusal: the panel stays red until something is typed.
  if (trying.value || !now) return;
  wrong.value = "";
  error.value = "";
});

async function unlockWith(by: "passphrase" | "passkey", task: () => Promise<"unlocked" | "wrong" | "wiped">): Promise<void> {
  if (trying.value) return;
  trying.value = by;
  wrong.value = "";
  error.value = "";
  await nextTick();
  cube.working(true);
  try {
    const outcome = await task();
    if (outcome === "wiped") session.noteWiped();
    else if (outcome === "wrong") wrong.value = by;
    if (outcome !== "unlocked") cube.working(false);
  } catch (err) {
    error.value = err instanceof WebAuthnError ? t(`shell.vault.webauthn.${err.reason}`) : errorText(t, errorCode(err));
    cube.working(false);
  } finally {
    passphrase.value = "";
    await nextTick();
    trying.value = "";
    field.value?.focus();
  }
}

const submit = () => {
  if (passphrase.value) void unlockWith("passphrase", () => session.vault.unlockPassphrase(passphrase.value));
  else if (vault.value.passphrase) field.value?.focus();
};
const passkey = () => unlockWith("passkey", () => session.vault.unlockWebAuthn());

async function forget(on: boolean): Promise<void> {
  forgotten.value = on;
  passphrase.value = "";
  wrong.value = "";
  error.value = "";
  await nextTick();
  if (on) heading.value?.focus();
  else field.value?.focus();
}
/** The 24 words open the account again as a new entry; this one stays closed. */
async function useWords(): Promise<void> {
  error.value = "";
  startAtWords.value = true;
  try {
    await session.accounts.add();
  } catch (err) {
    startAtWords.value = false;
    error.value = errorText(t, errorCode(err));
  }
}

const hasForm = computed(() => props.preview || vault.value.passphrase);
const alarm = computed(() => wrong.value !== "" || error.value !== "");
const title = computed(() => {
  if (forgotten.value) return t("prefs.x.forgotTitle");
  if (trying.value) return t("prefs.x.lockWait");
  if (wrong.value) return t(wrong.value === "passkey" ? "shell.lock.wrongKey" : "shell.lock.wrong");
  return t("prefs.x.lockTitle");
});
const left = computed(() => (props.preview || vault.value.maxFailures === null ? null : vault.value.maxFailures - vault.value.failures));
const tone = computed(() => {
  const { dark, light } = panelOf(lockPicture.value?.tone ?? "#1c71d8");
  return { "--chat-dark": dark, "--chat-light": light };
});
</script>

<template>
  <component :is="preview ? 'div' : 'main'" class="lock" :class="{ 'is-preview': preview }" :aria-labelledby="preview ? undefined : 'lock-title'" :data-lock="preview ? undefined : ''">
    <img v-if="lockPicture" class="lock__picture" :src="lockPicture.url" alt="" />
    <form :class="['lock__panel', { 'is-wrong': alarm }]" :data-sheet="alarm ? 'red' : 'chat'" :style="alarm ? undefined : tone" novalidate @submit.prevent="submit">
      <h1 :id="preview ? undefined : 'lock-title'" ref="heading" class="lock__title" tabindex="-1"><MaterialSymbol v-if="alarm" class="m3-icon" filled :icon="errorIcon" />{{ title }}</h1>
      <p v-if="error" class="lock__line" role="alert">{{ error }}</p>
      <template v-if="forgotten">
        <p class="lock__lead">{{ t("prefs.x.forgot1") }}</p>
        <ul class="lock__facts">
          <li><MaterialSymbol class="m3-icon" :icon="lock" />{{ t("prefs.x.forgot2") }}</li>
          <li><MaterialSymbol class="m3-icon" :icon="devices" />{{ t("prefs.x.forgot3") }}</li>
          <li><MaterialSymbol class="m3-icon" :icon="person" />{{ t("prefs.x.forgot4") }}</li>
        </ul>
        <button type="button" class="lock__open is-ready" data-lock-words @click="useWords">{{ t("prefs.x.useWords") }}</button>
        <div class="lock__ways"><button type="button" class="lock__way" data-lock-back @click="forget(false)"><MaterialSymbol class="m3-icon" :icon="arrowBack" />{{ t("shell.back") }}</button></div>
      </template>
      <template v-else>
        <p v-if="left !== null" class="lock__line" data-lock-attempts>{{ left <= 1 ? t("shell.lock.lastTry") : t("shell.lock.triesLeft", { count: String(left) }) }}</p>
        <BigField v-if="hasForm" ref="field" v-model="passphrase" type="password" class="lock__field" :label="t('prefs.x.lockField')" hide-label :placeholder="t('prefs.x.lockField')" name="unlockPassphrase" autocomplete="current-password" :maxlength="1024" :readonly="trying !== ''" :tone="wrong === 'passphrase' ? 'no' : ''" describedby="lock-title" />
        <!-- Always there: a live region must exist before its words. -->
        <p class="m3-visually-hidden" role="status">{{ trying ? t("shell.lock.opening") : wrong ? title : "" }}</p>
        <button v-if="hasForm" type="submit" :class="['lock__open', { 'is-ready': passphrase || trying }]" :aria-disabled="!passphrase || undefined" :disabled="trying !== ''"><CubeSpot v-if="trying" kind="lock" class="lock__cube" />{{ trying ? t("shell.lock.opening") : t("shell.lock.open") }}</button>
        <button v-if="!preview && vault.webauthn && !vault.passphrase" type="button" class="lock__open is-ready" :disabled="trying !== '' || !webauthnAvailable()" data-lock-passkey @click="passkey"><CubeSpot v-if="trying" kind="lock" class="lock__cube" /><MaterialSymbol v-else class="m3-icon" :icon="fingerprint" />{{ t("shell.lock.securityKey") }}</button>
        <div class="lock__ways">
          <button v-if="!preview && vault.webauthn && vault.passphrase" type="button" class="lock__way" :disabled="trying !== '' || !webauthnAvailable()" data-lock-passkey @click="passkey"><MaterialSymbol class="m3-icon" :icon="fingerprint" />{{ t("prefs.x.passkey") }}</button>
          <button type="button" class="lock__way" :disabled="trying !== '' || calls.running.value" data-lock-forgotten @click="forget(true)"><MaterialSymbol class="m3-icon" :icon="key" />{{ t("prefs.x.lockForgot") }}</button>
          <OtherAccounts v-if="!preview" allow-add lock />
        </div>
      </template>
    </form>
  </component>
</template>

<style>
@layer components {
  .lock {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    overflow: hidden;
    background-color: var(--lock-ground);
    font-family: var(--font);
    --_view: var(--app-viewport-height, 100dvh);
    --_icon: calc(22 * var(--u));
  }

  .lock__picture {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .lock__panel {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: calc(8 * var(--u));
    box-sizing: border-box;
    max-block-size: calc(100% - 72 * var(--u));
    margin-block-start: auto;
    overflow: hidden auto;
    padding: calc(20 * var(--u)) calc(12 * var(--u)) calc(28 * var(--u));
    border-radius: calc(20 * var(--u)) calc(20 * var(--u)) 0 0;
    scrollbar-width: none;
  }

  .lock__title {
    display: flex;
    align-items: center;
    gap: calc(10 * var(--u));
    margin: 0 calc(8 * var(--u)) calc(8 * var(--u));
    outline: none;
    font-size: min(calc(28 * var(--t)), 9.5vw);
    font-weight: var(--sheet-bold);
    line-height: var(--lh-120);
    overflow-wrap: anywhere;
  }

  .lock__title .m3-icon {
    flex: none;
    inline-size: calc(30 * var(--u));
    block-size: calc(30 * var(--u));
  }

  .is-wrong .lock__title {
    color: var(--sheet-alarm);
  }

  .lock__line,
  .lock__lead {
    margin: 0 calc(8 * var(--u)) calc(6 * var(--u));
    font: 600 calc(16 * var(--t)) / 1.35 var(--font);
  }

  .lock__lead {
    font-size: calc(18 * var(--t));
    font-weight: var(--sheet-bold);
  }

  .lock__facts {
    display: flex;
    flex-direction: column;
    gap: calc(12 * var(--u));
    margin: calc(4 * var(--u)) calc(8 * var(--u)) calc(12 * var(--u));
    padding: 0;
    font: 600 calc(16 * var(--t)) / 1.35 var(--font);
    list-style: none;
  }

  .lock__facts li {
    display: flex;
    gap: calc(14 * var(--u));
  }

  .lock__facts .m3-icon {
    flex: none;
  }

  .lock .lock__field {
    min-block-size: calc(60 * var(--u));
    border-radius: calc(20 * var(--u));
    background-color: var(--_strong);
    color: var(--_ink);
  }

  .lock .lock__field .big-field__box {
    padding: calc(4 * var(--u)) calc(20 * var(--u));
  }

  .lock .lock__field .big-field__input {
    color: inherit;
    font: 700 calc(18 * var(--t)) / 1.3 var(--font);
    caret-color: currentColor;
  }

  :where(.lock) .lock__field .big-field__input::placeholder {
    color: var(--_quiet);
    opacity: 1;
  }

  .lock .lock__field .m3-icon-button,
  .lock .lock__field .m3-icon-button__container {
    --_fg: inherit;
    color: inherit;
  }

  .lock .lock__field:focus-within {
    outline-color: var(--_ink);
  }

  :where(.lock) .lock__field.is-error:not(:focus-within) {
    outline: none;
  }

  .lock__open,
  .lock__way {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: calc(12 * var(--u));
    min-block-size: calc(60 * var(--u));
    padding: calc(6 * var(--u)) calc(16 * var(--u));
    border: 0;
    border-radius: calc(20 * var(--u));
    background-color: var(--_strong);
    color: inherit;
    font: 700 calc(18 * var(--t)) / 1.25 var(--font);
    cursor: pointer;
  }

  .lock__open.is-ready {
    background-color: var(--sheet-ink);
    color: var(--sheet-on-ink);
  }

  .lock__open:disabled,
  .lock__way:disabled {
    cursor: default;
  }

  .lock__way:disabled {
    opacity: 0.55;
  }

  .lock__open:focus-visible,
  .lock__way:focus-visible {
    outline: var(--focus-width) solid var(--_ink);
    outline-offset: -6px;
  }

  .lock__open.is-ready:focus-visible {
    outline-color: var(--sheet-on-ink);
  }

  .lock__cube {
    inline-size: calc(40 * var(--u));
    block-size: calc(40 * var(--u));
  }

  /* The other ways are one row, joined. */
  .lock__ways {
    display: flex;
    flex-wrap: wrap;
    gap: calc(2 * var(--u));
    margin-block-start: calc(8 * var(--u));
    overflow: hidden;
    border-radius: calc(20 * var(--u));
  }

  .lock__way {
    flex: 1 1 calc(150 * var(--u));
    min-block-size: calc(56 * var(--u));
    border-radius: calc(12 * var(--u));
    font-size: calc(16 * var(--t));
  }

  @media (width >= 600px) {
    .lock:not(.is-preview) .lock__panel {
      align-self: flex-end;
      inline-size: calc(500 * var(--u));
      overflow: visible;
      padding: calc(24 * var(--u)) calc(16 * var(--u)) calc(16 * var(--u));
      border-radius: calc(20 * var(--u)) 0 0;
    }

    /* The picture rounds where it meets the panel. */
    :where(.lock:not(.is-preview)) .lock__panel::before,
    :where(.lock:not(.is-preview)) .lock__panel::after {
      position: absolute;
      inline-size: 12px;
      block-size: 12px;
      background: radial-gradient(circle at 0 0, transparent 12px, var(--_f) 12.5px);
      content: "";
    }

    :where(.lock:not(.is-preview)) .lock__panel::before { inset: auto 0 100% auto; }
    :where(.lock:not(.is-preview)) .lock__panel::after { inset: auto 100% 0 auto; }

    .lock:not(.is-preview) .lock__title {
      margin-inline: calc(12 * var(--u));
      font-size: calc(34 * var(--t));
    }

    .lock:not(.is-preview) .lock__line,
    .lock:not(.is-preview) .lock__lead,
    .lock:not(.is-preview) .lock__facts {
      margin-inline: calc(12 * var(--u));
    }

    .lock:not(.is-preview) .lock__field,
    .lock:not(.is-preview) .lock__open {
      min-block-size: calc(68 * var(--u));
    }

    .lock:not(.is-preview) .lock__way {
      min-block-size: calc(60 * var(--u));
    }
  }

  /* Taller than the window: the panel scrolls, some of the picture stays. */
  @media (width >= 600px) and (height < 620px) {
    .lock:not(.is-preview) .lock__panel {
      overflow: hidden auto;
    }
  }
}
</style>
