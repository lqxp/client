<script setup lang="ts">
/**
 * Verification of a conversation (container of VerifyPane): scan the other
 * person's code (the core compares the key hashes it carries with its own
 * view of the conversation, both directions, and a match marks the contact
 * verified), or read the 8 words aloud. The loss of deniability of MLS 1:1
 * is stated in the pane. "They match" approves the key of what is shown, no
 * other: when the contact's key changed meanwhile, the comparison closes and
 * the new number waits for a press of its own, so that a second press on
 * "They match" cannot approve it unread.
 */
import { computed, ref, watch } from "vue";
import VerifyPane from "@/features/verify/VerifyPane.vue";
import KeyChangedAgain from "@/features/verify/KeyChangedAgain.vue";
import type { VerifyResult } from "@/features/verify/types";
import { accentFor } from "@/features/chat/types";
import { useI18n } from "@/composables/useI18n";
import IconButton from "@/ui/m3/IconButton.vue";
import PageDialog from "@/ui/PageDialog.vue";
import { arrowBack } from "@/ui/icons/symbols";
import QrScanner from "@/ui/QrScanner.vue";
import { conversations } from "@/qxp2/store/conversations";
import { avatars } from "@/qxp2/store/avatars";
import { chatTint } from "@/ui/chatTint";
import { errorCode } from "@/qxp2/client";
import { shownAccount } from "@/qxp2/store/shown";
import { errorText } from "@/shell/errors";
import type { ContactView, SafetyView } from "@/qxp2/protocol";

const props = defineProps<{ open: boolean; contact: ContactView }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

const shown = ref<SafetyView | null>(null);
const changedAgain = ref(false);
const error = ref("");
const scanning = ref(false);
const comparison = ref<VerifyResult | null>(null);

const name = computed(() => props.contact.displayName || t("qxp2.unnamed"));
const title = computed(() => (changedAgain.value ? t("shell.safety.changedAgainTitle") : t("shell.safety.title", { name: name.value })));

async function read(): Promise<void> {
  const id = props.contact.conversation;
  shown.value = null;
  changedAgain.value = false;
  error.value = "";
  comparison.value = null;
  scanning.value = false;
  const account = shownAccount();
  try {
    const safety = await conversations.safety(id, account);
    if (props.contact.conversation === id) shown.value = safety;
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  }
}
watch([() => props.open, () => props.contact.conversation], ([open]) => open && void read(), { immediate: true });

async function setVerified(verified: boolean): Promise<void> {
  comparison.value = null;
  const key = verified ? shown.value?.key : null;
  if (key !== undefined) await answer((id) => conversations.setVerified(id, key));
}

async function noMatch(): Promise<void> {
  comparison.value = "saidNo";
  const key = shown.value?.key;
  if (key) await answer((id) => conversations.checkFailed(id, key));
}

/** Records what the person answered, about the key of the number on screen only. */
async function answer(record: (id: ContactView["conversation"]) => Promise<void>): Promise<void> {
  error.value = "";
  try {
    await record(props.contact.conversation);
  } catch (err) {
    if (errorCode(err) === "conflict") {
      shown.value = null;
      changedAgain.value = true;
    } else error.value = errorText(t, errorCode(err));
  }
}

async function onScanned(text: string): Promise<void> {
  const account = shownAccount();
  scanning.value = false;
  error.value = "";
  try {
    const content = await conversations.decodeQr(text);
    if (content.kind !== "safetyNumber") {
      comparison.value = "notSafetyCode";
      return;
    }
    comparison.value = await conversations.verifyQr(props.contact.conversation, text, account);
  } catch (err) {
    const failure = errorCode(err);
    if (failure === "unsupported") comparison.value = "unsupported";
    else if (failure === "invalid") comparison.value = "notSafetyCode";
    else error.value = errorText(t, failure);
  }
}
</script>

<template>
  <PageDialog v-if="open" :label="title" @close="emit('close')">
    <header class="verify-head">
      <IconButton :icon="arrowBack" :label="t('shell.back')" data-verify-back @click="emit('close')" />
      <h1>{{ title }}</h1>
    </header>
    <div class="verify-page">
    <KeyChangedAgain v-if="changedAgain" :name="name" @show="read" />
    <VerifyPane
      v-else
      :name="name"
      :verified="contact.verified"
      :code="shown?.qr ?? ''"
      :colour="chatTint(avatars.of(contact.conversation), accentFor(contact.conversation))['--chat-dark']"
      :tint="chatTint(avatars.of(contact.conversation), accentFor(contact.conversation))"
      :digits="shown?.digits ?? ''"
      :words="shown?.words ?? null"
      :result="comparison"
      :scanning="scanning"
      :error="error"
      @scan="scanning = true"
      @confirm="setVerified(true)"
      @deny="noMatch"
      @unverify="setVerified(false)"
    >
      <template #scanner><QrScanner v-if="scanning" @scanned="(text) => void onScanned(text)" /></template>
    </VerifyPane>
    </div>
  </PageDialog>
</template>

<style>
@layer components {
  .verify-head {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--s-8);
    padding: var(--s-8);
  }

  .verify-head h1 {
    margin: 0;
    font: var(--t-title-large);
  }

  .verify-page {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    padding: 0 var(--s-8) var(--s-8);
    overflow-y: auto;
  }
}
</style>
