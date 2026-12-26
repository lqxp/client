<script setup lang="ts">
/**
 * Asked when the core refuses to send because the key of a contact changed
 * since it was verified (`call` in qxp2/client.ts). It names the contact the
 * core refused, which is not always the open conversation.
 */
import { computed, provide, ref, watch } from "vue";
import KeyNote from "@/features/verify/KeyNote.vue";
import { useI18n } from "@/composables/useI18n";
import { keyQuestion } from "@/qxp2/keyQuestion";
import { session } from "@/qxp2/store/session";
import SafetyNumberDialog from "@/shell/SafetyNumberDialog.vue";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import { sheetHost } from "@/ui/m3/sheetHost";
import type { ConversationId } from "@/qxp2/protocol";

const { t } = useI18n();
const contactOf = (id: ConversationId | undefined) => session.state.snapshot.contacts.find((c) => c.conversation === id);
const contact = computed(() => contactOf(keyQuestion.value?.contact));
const name = computed(() => contact.value?.displayName || t("qxp2.unnamed"));
const verifying = ref<ConversationId>();
const verified = computed(() => contactOf(verifying.value));

// Locked, logged out or removed meanwhile: nobody can answer, so nothing leaves.
watch([keyQuestion, contact], () => {
  if (keyQuestion.value && !contact.value) keyQuestion.value.answer(false);
}, { immediate: true });

// A call covers the page from the top layer, and it is what may be asked about
// (placing or answering one): the question opens there too, on top of it.
const layer = ref<HTMLElement | null>(null);
provide(sheetHost, layer);
watch([contact, layer], ([asked, el]) => {
  if (!asked || !el?.showPopover) return;
  if (el.matches(":popover-open")) el.hidePopover();
  el.showPopover();
}, { immediate: true, flush: "post" });

function answer(yes: boolean): void {
  const question = keyQuestion.value;
  if (!question) return;
  if (yes) session.hideKeyChangeNotice(question.contact);
  question.answer(yes);
}

function verify(): void {
  verifying.value = keyQuestion.value?.contact;
  answer(false);
}
</script>

<template>
  <div ref="layer" class="key-question" popover="manual"></div>
  <Sheet :open="contact !== undefined" :title="t(contact?.checkFailed ? 'conversation.keyGate.failed' : 'conversation.keyGate.title', { name })" role="alertdialog" @close="answer(false)">
    <KeyNote><p>{{ t("conversation.keyGate.body", { name }) }}</p></KeyNote>
    <div class="key-question__actions">
      <Button variant="text" data-key-continue @click="answer(true)">{{ t("conversation.keyGate.send") }}</Button>
      <Button variant="filled" data-key-verify @click="verify">{{ t("conversation.keyGate.verify") }}</Button>
    </div>
  </Sheet>
  <SafetyNumberDialog v-if="verified" :open="true" :contact="verified" @close="verifying = undefined" />
</template>

<style>
@layer components {
  /* Only carries its sheets to the top layer: no room of its own, so it blocks nothing once they are gone. */
  .key-question {
    inset: 0 auto auto 0;
    inline-size: 0;
    block-size: 0;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: visible;
  }

  .key-question__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--s-8);
    margin-block-start: var(--s-16);
  }
}
</style>
