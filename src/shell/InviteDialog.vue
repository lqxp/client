<script setup lang="ts">
/**
 * "Add someone": one choice first, then only what it needs.
 * Show my code: a one-time link, made at once, as a QR code and as text.
 * Scan or paste: the camera, or the link someone sent (a link opened from
 * outside lands here, filled in). A short code to read aloud stays as the
 * secondary way. Finding someone by @username comes, not built
 * yet, so it is not offered. Groups have their own entries (FAB menu).
 */
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Progress from "@/ui/m3/Progress.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import TextField from "@/ui/m3/TextField.vue";
import QrCode from "@/ui/QrCode.vue";
import QrScanner from "@/ui/QrScanner.vue";
import { key, qrCode, qrCodeScanner } from "@/ui/icons/symbols";
import { conversations } from "@/qxp2/store/conversations";
import { errorCode } from "@/qxp2/client";
import { shownAccount } from "@/qxp2/store/shown";
import { errorText } from "@/shell/errors";
import { hasInviteSecret } from "@/shell/invite";
import { isGroupLink } from "@/qxp2/store/groupRules";
import { formatCountdown, secondsLeft } from "@/shell/backupInvite";
import type { ErrorCode, InviteCode } from "@/qxp2/protocol";

type Step = "choose" | "show" | "use" | "code";

const props = defineProps<{ open: boolean; initialLink: string }>();
const emit = defineEmits<{ close: []; joined: []; joinGroup: [link: string] }>();
const { t } = useI18n();

const step = ref<Step>("choose");
const link = ref("");
const join = ref("");
const busy = ref(false);
const error = ref("");
const notice = ref("");
const scanning = ref(false);

const code = ref<InviteCode | null>(null);
const nowMs = ref(Date.now());
let ticker: ReturnType<typeof setInterval> | null = null;
const left = computed(() => (code.value ? secondsLeft(code.value.expiresAtMs, nowMs.value) : 0));
const typedCode = ref("");
const codeBusy = ref(false);
const codeError = ref("");

function stopTicker(): void {
  if (ticker !== null) clearInterval(ticker);
  ticker = null;
}
onBeforeUnmount(stopTicker);

function go(next: Step): void {
  step.value = next;
  error.value = "";
  notice.value = "";
  scanning.value = false;
  if (next === "show" && !link.value) void create();
}

async function createCode(): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    code.value = await conversations.createInviteCode();
    nowMs.value = Date.now();
    stopTicker();
    ticker = setInterval(() => {
      nowMs.value = Date.now();
      if (left.value === 0) stopTicker();
    }, 1000);
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

/** Plain words for the two answers a typed code can get; the rest as usual. */
function codeErrorText(failure: ErrorCode): string {
  if (failure === "invalid") return t("shell.inviteCode.invalid");
  if (failure === "notFound") return t("shell.inviteCode.notFound");
  return errorText(t, failure);
}

async function acceptCode(): Promise<void> {
  if (codeBusy.value || !typedCode.value.trim()) return;
  codeBusy.value = true;
  codeError.value = "";
  try {
    await conversations.acceptInviteCode(typedCode.value);
    typedCode.value = "";
    emit("joined");
  } catch (err) {
    codeError.value = codeErrorText(errorCode(err));
  } finally {
    codeBusy.value = false;
  }
}

watch(
  [() => props.open, () => props.initialLink],
  ([open, initial]) => {
    if (!open) return;
    // A link shown earlier may have been used since: never show it again.
    link.value = "";
    code.value = null;
    stopTicker();
    codeError.value = "";
    error.value = "";
    notice.value = "";
    scanning.value = false;
    step.value = initial ? "use" : "choose";
    if (initial) join.value = initial;
  },
  { immediate: true }
);

async function create(): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    link.value = await conversations.createInvite();
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(link.value);
    notice.value = t("qxp2.invite.copied");
  } catch {
    notice.value = t("qxp2.invite.copyFailed");
  }
}

async function accept(account = shownAccount()): Promise<void> {
  if (isGroupLink(join.value)) {
    emit("joinGroup", join.value);
    join.value = "";
    return;
  }
  if (!hasInviteSecret(join.value)) {
    error.value = t("shell.invite.notALink");
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    await conversations.acceptInvite(join.value, account);
    join.value = "";
    emit("joined");
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

/** A scanned code is routed by the core: an invitation is accepted, anything else is explained. */
async function onScanned(text: string): Promise<void> {
  const account = shownAccount();
  scanning.value = false;
  error.value = "";
  try {
    const content = await conversations.decodeQr(text);
    if (content.kind === "safetyNumber") {
      error.value = t("shell.invite.safetyCode");
      return;
    }
    join.value = content.link;
  } catch {
    error.value = t("shell.invite.notALink");
    return;
  }
  await accept(account);
}

function select(event: FocusEvent): void {
  if (event.target instanceof HTMLInputElement) event.target.select();
}
</script>

<template>
  <Sheet :open="open" :title="t('shell.add.title')" :detent="scanning ? 'full' : 'content'" @close="emit('close')">
    <div class="settings-pane__body" :data-add-step="step">
      <template v-if="step === 'choose'">
        <List :label="t('shell.add.title')">
          <ListItem :headline="t('shell.add.show')" :supporting="t('shell.add.showHint')" :icon="qrCode" tone="primary" interactive chevron data-add-show @click="go('show')" />
          <ListItem :headline="t('shell.add.use')" :supporting="t('shell.add.useHint')" :icon="qrCodeScanner" tone="primary" interactive chevron data-add-use @click="go('use')" />
        </List>
        <Button class="settings-block__start" variant="text" :icon="key" data-add-code @click="go('code')">{{ t("shell.add.code") }}</Button>
      </template>

      <section v-else-if="step === 'show'" class="settings-block" :aria-label="t('shell.add.show')">
        <p class="settings-block__hint">{{ t("shell.add.showHint") }}</p>
        <Progress v-if="busy && !link" :label="t('shell.add.show')" />
        <template v-if="link">
          <QrCode :value="link" :label="t('shell.invite.qr')" />
          <div class="settings-block__pair invite__link">
            <TextField class="invite__grow" :model-value="link" :label="t('shell.invite.link')" readonly data-invite-link @focus="select" />
            <Button variant="tonal" @click="copy">{{ t("qxp2.invite.copy") }}</Button>
          </div>
        </template>
      </section>

      <section v-else-if="step === 'use'" class="settings-block" :aria-label="t('shell.add.use')">
        <QrScanner v-if="scanning" @scanned="(text) => void onScanned(text)" />
        <Button v-else class="settings-block__start" variant="filled" :icon="qrCodeScanner" @click="scanning = true">{{ t("shell.invite.scan") }}</Button>
        <form class="settings-block__pair" @submit.prevent="accept()">
          <TextField v-model="join" class="invite__grow" :label="t('qxp2.invite.paste')" name="invite" spellcheck="false" />
          <Button type="submit" :disabled="busy || !join">{{ t("qxp2.invite.accept") }}</Button>
        </form>
      </section>

      <section v-else class="settings-block" :aria-label="t('shell.inviteCode.title')">
        <p class="settings-block__hint">{{ t("shell.inviteCode.hint") }}</p>
        <Button v-if="!code || left === 0" class="settings-block__start" variant="tonal" :disabled="busy" @click="createCode">
          {{ code ? t("shell.inviteCode.again") : t("shell.inviteCode.create") }}
        </Button>
        <template v-if="code">
          <p v-if="left > 0" class="invite__code" :aria-label="t('shell.inviteCode.label')" data-invite-code>{{ code.code }}</p>
          <p v-if="left > 0" class="settings-block__hint" data-invite-countdown :data-seconds="left">{{ t("shell.inviteCode.validFor", { time: formatCountdown(left) }) }}</p>
          <p v-else class="settings-block__hint" role="status" data-invite-code-expired>{{ t("shell.inviteCode.expired") }}</p>
        </template>
        <form class="settings-block__pair" @submit.prevent="acceptCode">
          <TextField v-model="typedCode" class="invite__grow" :label="t('shell.inviteCode.type')" name="inviteCode" autocapitalize="characters" spellcheck="false" :maxlength="32" :counter="false" />
          <Button type="submit" :disabled="codeBusy || !typedCode.trim()">{{ t("shell.inviteCode.use") }}</Button>
        </form>
        <div v-if="codeBusy" class="settings-block" role="status" data-invite-code-checking>
          <p class="settings-block__hint">{{ t("shell.inviteCode.checking") }}</p>
          <Progress :label="t('shell.inviteCode.checking')" />
        </div>
        <p v-if="codeError" class="settings-block__error" role="alert" data-invite-code-error>{{ codeError }}</p>
      </section>

      <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
      <p v-if="notice" class="settings-block__hint" role="status">{{ notice }}</p>
    </div>
    <template v-if="step !== 'choose'" #actions>
      <Button variant="text" data-add-back @click="go('choose')">{{ t("shell.back") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  /* The field's label stands above its box: clear of the code. */
  .invite__link {
    margin-block-start: var(--s-16);
  }

  .invite__grow {
    flex: 1 1 14rem;
    min-inline-size: 0;
  }

  /* Short invite code: big enough to read aloud. */
  .invite__code {
    margin: 0;
    font-size: var(--t-display-small-size);
    font-weight: var(--t-display-small-weight);
    line-height: var(--t-display-small-line-height);
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--ls-label-large);
  }
}
</style>
