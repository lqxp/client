<script setup lang="ts">
/**
 * The whole app: starts the qxp.2 worker and
 * shows onboarding or the conversations. Everything sensitive runs in the
 * worker (Rust core compiled to WebAssembly); views only show state.
 */
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "@/composables/useI18n";
import { qxp2RuntimeConfig } from "@/config/runtime";
import { session, startSession } from "@/qxp2/store/session";
import { errorCode, terminateWorker } from "@/qxp2/client";
import { checkReleaseLog, release } from "@/shell/releaseState";
import RecoverySetup from "@/shell/RecoverySetup.vue";
import BusyCube from "@/shell/arrival/BusyCube.vue";
import AtNamePage from "@/shell/arrival/AtNamePage.vue";
import { atDue, atNames } from "@/shell/arrival/atName";
import { photoFailed, wordsShownFor } from "@/shell/arrival/arrival";
import { conversations } from "@/qxp2/store/conversations";
import { avatars } from "@/qxp2/store/avatars";
import { channel } from "@/qxp2/store/channel";
import OnboardingScreen from "@/shell/OnboardingScreen.vue";
import ChatLayout from "@/shell/ChatLayout.vue";
import { followAccount } from "@/features/chat/chatWork";
import { callHistory } from "@/features/callhist/store";
import { closePairing, devices } from "@/features/devices/store";
import { calls } from "@/features/calls/callStore";
import { otherAccount } from "@/shell/notifications";
import Sheet from "@/ui/m3/Sheet.vue";
import AlarmBanner from "@/shell/AlarmBanner.vue";
import ReleaseBanner from "@/shell/ReleaseBanner.vue";
import KeyQuestionSheet from "@/shell/KeyQuestionSheet.vue";
import LockScreen from "@/shell/LockScreen.vue";
import AccountSwitcher from "@/shell/AccountSwitcher.vue";
import UnreadableScreen from "@/shell/UnreadableScreen.vue";
import { useAutoLock } from "@/shell/autoLock";
import { pendingInvite } from "@/shell/invite";
import { dropSignupInvite, signupInvite } from "@/shell/signupInvite";
import { errorText } from "@/shell/errors";
import GateScreen from "@/shell/GateScreen.vue";
import NoticeCard from "@/shell/NoticeCard.vue";
import ProfileChoice from "@/shell/ProfileChoice.vue";
import RecoveryNotice from "@/shell/RecoveryNotice.vue";
import Button from "@/ui/m3/Button.vue";
import { error, info, refresh } from "@/ui/icons/symbols";

const { t } = useI18n();
const route = useRoute();
const state = session.state;

const enabled = computed(() => qxp2RuntimeConfig.value?.enabled === true);

useAutoLock();

/** Start failures with their own text (another tab, a refused signed configuration). */
const startFailure = computed(() => {
  const code = state.startError;
  if (code === "busy") return t("qxp2.errors.busy");
  if (code === "oldStore" || code === "storage" || code?.startsWith("config")) return errorText(t, code);
  return t("qxp2.errors.start");
});

// Once the worker runs, the core checks the served release against the log.
watch(
  () => state.phase,
  (phase) => {
    if (phase === "ready") void checkReleaseLog(session.checkRelease);
  }
);

// A release the core refuses: the app stops (App.vue shows the refusal).
watch(
  () => release.value?.kind,
  (kind) => {
    if (kind === "belowMinimum") terminateWorker();
  }
);

/** Where the release check stands (tests and support): log state, or the refusal. */
const releaseLog = computed(() => {
  const status = release.value;
  if (!status) return "checking";
  return status.kind === "ok" ? status.log : status.kind;
});

/** The 24 words come before anything else. */
const words = computed(() => state.snapshot.recoveryRequired || wordsShownFor.value === state.snapshot.vault.account);
const photoSeen = (): void => void (photoFailed.value = false);

function reload(): void {
  window.location.reload();
}

onMounted(() => {
  const config = qxp2RuntimeConfig.value;
  if (config?.enabled) void startSession(config);
});

// An invitation link opened while the app is already loaded only changes
// the fragment: follow the route, not just the first mount.
watch(
  () => route.query["invite"],
  (invite) => {
    if (typeof invite === "string" && invite) pendingInvite.value = window.location.href;
  },
  { immediate: true }
);

// Keyed on the account: what was read of one is never shown, nor asked about, under the next one's name.
watch(
  () => (state.snapshot.loggedIn ? (state.snapshot.vault.account ?? "") : null),
  (account) => {
    conversations.reset();
    channel.reset();
    callHistory.reset();
    closePairing();
    devices.list = [];
    if (account !== null) void conversations.start();
  },
  { immediate: true }
);

// Unsent work stays with its account, and goes when that one locks. Before the chats of the next one are drawn.
watch(
  () => ({ vault: state.snapshot.vault, loggedIn: state.snapshot.loggedIn }),
  ({ vault, loggedIn }, old) => {
    followAccount(vault, loggedIn, old && { account: old.vault.account, closes: old.vault.passphrase || old.vault.webauthn !== null });
  },
  { immediate: true }
);

/** The account of a notification clicked on another one's screen, while it can be switched to. */
const notified = computed(() => state.snapshot.vault.accounts.find((a) => a.id === otherAccount.value && a.id !== state.snapshot.vault.account)?.id ?? null);
const switchError = ref("");
watch(notified, () => (switchError.value = ""));

async function toNotified(): Promise<void> {
  if (notified.value === null) return;
  switchError.value = "";
  try {
    await session.accounts.switchTo(notified.value);
    otherAccount.value = null;
  } catch (err) {
    switchError.value = errorText(t, errorCode(err));
  }
}

// Keyed on the login too: switching accounts must not keep the other one's pictures.
watch(
  () => (state.snapshot.loggedIn ? state.snapshot.login : null),
  (login) => {
    if (login !== null) void avatars.start();
    else avatars.reset();
  },
  { immediate: true }
);
</script>

<template>
  <div class="shell" :aria-busy="state.phase === 'starting'" :data-release-log="releaseLog">
    <GateScreen v-if="!enabled" tag="div" :title="t('qxp2.disabled')" title-id="shell-disabled" :icon="info" role="status" />
    <BusyCube v-else-if="state.phase === 'idle' || state.phase === 'starting'" :label="t('qxp2.loading')" />
    <GateScreen v-else-if="state.phase === 'failed'" tag="div" :title="startFailure" title-id="shell-start-error" :icon="error" tone="error" role="alert" data-start-error>
      <div class="gate__actions">
        <Button variant="tonal" :icon="refresh" @click="reload">{{ t("shell.release.reload") }}</Button>
      </div>
    </GateScreen>
    <template v-else>
      <ReleaseBanner />
      <AlarmBanner />
      <RecoveryNotice v-if="state.snapshot.loggedIn && !words" :change="state.snapshot.recoveryChange" :words-needed="state.snapshot.backupNeedsWords" @seen="session.recovery.changeSeen()" />
      <NoticeCard v-if="state.snapshot.configOutdated" class="shell-banner" role="status" data-config-outdated>
        <p>{{ t("shell.config.outdated") }}</p>
        <template #actions><Button variant="text" @click="reload">{{ t("shell.release.reload") }}</Button></template>
      </NoticeCard>
      <!-- Somebody already in opened an invitation to sign up: it is kept for the account they may add. -->
      <NoticeCard v-if="signupInvite && state.snapshot.loggedIn && !words" class="shell-banner" role="status" data-signup-invite>
        <p>{{ t("shell.arrival.invHere") }}</p>
        <template #actions><Button variant="text" @click="dropSignupInvite">{{ t("shell.ok") }}</Button></template>
      </NoticeCard>
      <NoticeCard v-if="photoFailed && state.snapshot.loggedIn && !words" class="shell-banner" role="status" data-photo-failed>
        <p>{{ t("shell.arrival.photoFailed") }}</p>
        <template #actions><Button variant="text" @click="photoSeen">{{ t("shell.ok") }}</Button></template>
      </NoticeCard>
      <NoticeCard v-if="notified" class="shell-banner" role="alert" data-notified-elsewhere>
        <p>{{ switchError || t(calls.running.value ? "shell.accounts.inCall" : "shell.notifications.otherAccount") }}</p>
        <template #actions>
          <Button variant="text" data-notified-stay @click="otherAccount = null">{{ t("shell.leaving.stay") }}</Button>
          <Button variant="text" data-notified-switch @click="toNotified">{{ t("shell.notifications.switch") }}</Button>
        </template>
      </NoticeCard>
      <NoticeCard v-if="state.leftUnsent && state.leftUnsent === state.snapshot.vault.account" class="shell-banner" role="alert" data-left-unsent>
        <p>{{ t("shell.leaving.locked") }}</p>
        <template #actions><Button variant="text" @click="session.dismissLeftUnsent()">{{ t("shell.leaving.read") }}</Button></template>
      </NoticeCard>
      <Teleport to="body">
        <div v-if="state.covered" class="shell-cover" role="status" data-cover>
          <LoadingIndicator :label="t('shell.attachment.loading')" />
          <p>{{ t("shell.attachment.loading") }}</p>
        </div>
      </Teleport>
      <Sheet :open="state.leaving" role="alertdialog" :title="t('shell.leaving.title')" data-leaving @close="session.answerLeaving(false)">
        <p>{{ t("shell.leaving.body") }}</p>
        <template #actions>
          <Button variant="text" data-leaving-go @click="session.answerLeaving(true)">{{ t("shell.leaving.go") }}</Button>
          <Button data-leaving-stay @click="session.answerLeaving(false)">{{ t("shell.leaving.stay") }}</Button>
        </template>
      </Sheet>
      <!-- Keyed on the account: a confirmation or a form left open is about the account it was opened on. -->
      <!-- Nothing here opens, erases or goes round the refused account: another try, or another account. -->
      <GateScreen
        v-if="state.snapshot.vault.refused"
        :key="`refused-${state.snapshot.vault.account}`"
        :title="errorText(t, state.snapshot.vault.refused)"
        title-id="shell-start-error"
        :icon="error"
        tone="error"
        role="alert"
        data-start-error
      >
        <div class="gate__actions">
          <Button variant="tonal" :icon="refresh" @click="reload">{{ t("shell.release.reload") }}</Button>
        </div>
        <AccountSwitcher :allow-add="false" />
      </GateScreen>
      <UnreadableScreen v-else-if="state.snapshot.vault.unreadable" :key="`unreadable-${state.snapshot.vault.account}`" :why="state.snapshot.vault.unreadable" />
      <LockScreen v-else-if="state.snapshot.vault.locked" :key="`lock-${state.snapshot.vault.account}`" />
      <OnboardingScreen v-else-if="!state.snapshot.loggedIn" />
      <RecoverySetup v-else-if="words" :key="`recovery-${state.snapshot.vault.account}`" />
      <ProfileChoice v-else-if="state.snapshot.profileChoiceDue" :key="`profile-${state.snapshot.vault.account}`" />
      <div v-else-if="atNames && atDue" class="arrival-stack"><AtNamePage :names="atNames" @done="atDue = false" /></div>
      <ChatLayout v-else :key="`chats-${state.snapshot.vault.account}`" />
      <KeyQuestionSheet />
    </template>
  </div>
</template>

<style>
@layer components {
  .shell {
    display: flex;
    flex-direction: column;
    /* A call docked or ringing along the top edge takes its height. */
    block-size: calc(var(--app-viewport-height, 100dvh) - var(--call-top, 0px));
    padding-block: var(--app-safe-top) var(--app-safe-bottom);
    background: var(--c-surface-container);
    color: var(--c-on-surface);
  }

  /* No band of another colour under the notch. */
  .shell:has(> :is(.arrival-stack, .arrival, .arrival-busy)) {
    background: var(--c-surface);
  }

  /* A sheet reaches every edge of the screen and leaves the safe areas free itself. */
  .shell:has(> .arrival-stack):not(:has(> .shell-banner)) {
    padding: 0;
  }

  .shell-cover {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--s-12);
    background: var(--c-surface-container);
    color: var(--c-on-surface-variant);
    font-family: var(--font);
    font-size: var(--t-body-large-size);
    line-height: var(--t-body-large-line-height);
  }

  .shell-cover p {
    margin: 0;
  }

  .shell-banner {
    margin: var(--s-8) var(--s-8) 0;
  }
}

/* Not laid out at all, so no sheet, menu or ringing call opened over the page stays above the cover, nor in reach of the keyboard. */
@layer overrides {
  body:has(> .shell-cover) > :not(.shell-cover, :has([data-leaving])) {
    display: none;
  }
}
</style>
