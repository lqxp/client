<script setup lang="ts">
/**
 * What a chat row's menu asks before it acts, each as a bottom sheet:
 * clearing the history, deleting the chat, leaving a group (alert dialogs
 * that say what goes and what stays), and the local name of a contact.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import TextField from "@/ui/m3/TextField.vue";
import { MAX_NICKNAME_BYTES, nicknameError, type ChatListAsk } from "./flags";

const props = defineProps<{ ask: ChatListAsk | null; busy?: boolean; error?: string }>();
const emit = defineEmits<{ close: []; confirm: [ask: ChatListAsk, nickname: string] }>();
const { t } = useI18n();

const typed = ref("");
// The sheet keeps its last text while it slides away.
const last = ref<ChatListAsk | null>(null);
watch(
  () => props.ask,
  (ask) => {
    if (!ask) return;
    last.value = ask;
    typed.value = ask.nickname;
  },
  { immediate: true }
);
const kind = computed(() => last.value?.kind ?? "clear");
const name = computed(() => last.value?.name ?? "");
const bad = computed(() => nicknameError(typed.value));

function confirm(): void {
  if (props.ask && !(props.ask.kind === "rename" && bad.value)) emit("confirm", props.ask, typed.value.trim());
}
</script>

<template>
  <Sheet :open="ask !== null" :title="t(`chatList.ask.${kind}.title`, { name })" :role="kind === 'rename' ? 'dialog' : 'alertdialog'" :data-chat-ask="kind" @close="emit('close')">
    <form v-if="kind === 'rename'" class="chat-ask" @submit.prevent="confirm">
      <TextField v-model="typed" :label="t('chatList.ask.rename.label')" :supporting="t('chatList.ask.rename.body')" :error="bad ? t('chatList.ask.rename.tooLong') : ''" :maxlength="MAX_NICKNAME_BYTES" name="nickname" />
    </form>
    <p v-else class="chat-ask" data-chat-ask-body>{{ t(`chatList.ask.${kind}.body`, { name }) }}</p>
    <p v-if="error" class="chat-ask chat-ask__error" role="alert">{{ error }}</p>
    <template #actions>
      <Button variant="text" @click="emit('close')">{{ t("shell.cancel") }}</Button>
      <Button :variant="kind === 'rename' ? 'filled' : 'danger'" :disabled="busy || (kind === 'rename' && bad)" data-chat-ask-yes @click="confirm">{{ t(`chatList.ask.${kind}.yes`) }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .chat-ask {
    margin: 0;
    padding: var(--s-8) var(--s-24);
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .chat-ask__error {
    color: var(--c-error);
  }
}
</style>
