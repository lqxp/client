<script setup lang="ts">
/**
 * One message's details: when it was sent and, for our own
 * messages, when each recipient's confirmation reached this device. The
 * times are arrivals here, not the recipient's clock: confirmations wait
 * before they leave, so the sheet says so. In a group it lists who has it
 * ("Seen by"). A bottom sheet on phones.
 */
import { computed, ref, watch } from "vue";
import { dateFormat } from "@/utils/intl";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import { receiptOf } from "@/features/chat/receipts";
import { messageInfo } from "@/features/receipts/store";
import { groups } from "@/qxp2/store/groups";
import { contactKeyId, conversationId } from "@/qxp2/decode";
import type { MessageInfo } from "@/qxp2/protocol";
import type { MessageView } from "@/features/chat/types";

const props = defineProps<{ message: MessageView | null; conversation?: string | null }>();
const emit = defineEmits<{ close: [] }>();
const { t, locale } = useI18n();

const receipt = computed(() => (props.message ? receiptOf(props.message) : null));
const info = ref<MessageInfo | null>(null);

watch(
  [() => props.message?.id, () => props.conversation, () => props.message?.receipt?.tick],
  async ([id, conversation]) => {
    info.value = null;
    if (!id || !conversation || !props.message?.own) return;
    try {
      const found = await messageInfo(conversation, id);
      if (props.message?.id === id) info.value = found;
    } catch (err) {
      // Not ours, or gone: the sheet keeps what the view knows.
      console.warn("message info not read", err);
    }
  },
  { immediate: true }
);

function when(ms: number | undefined): string {
  if (ms === undefined) return "";
  try {
    return dateFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
  } catch {
    return "";
  }
}

const sent = computed(() => (props.message ? when(info.value?.sentAtMs ?? props.message.sentAtMs) : ""));
const recipients = computed(() => info.value?.recipients ?? []);
const isGroup = computed(() => recipients.value.some((r) => r.member !== undefined));
const name = (member: string | undefined): string => (member && props.conversation ? groups.nameOf(conversationId(props.conversation), contactKeyId(member)) : null) || t("qxp2.unnamed");
const title = computed(() => (isGroup.value && receipt.value?.seenBy ? t("message.seenBy", { count: String(receipt.value.seenBy.length) }) : t("message.info")));

function line(r: { delivered: boolean; deliveredAtMs?: number; read: boolean; readAtMs?: number }): string {
  const parts = [r.delivered ? [t("message.tick.delivered"), when(r.deliveredAtMs)].filter(Boolean).join(" ") : t("receipts.notYetDelivered")];
  if (r.read) parts.push([t("message.tick.read"), when(r.readAtMs)].filter(Boolean).join(" "));
  return parts.join(" · ");
}
</script>

<template>
  <Sheet :open="message !== null" :title="title" detent="half" @close="emit('close')">
    <List :label="t('message.info')">
      <ListItem :headline="t('message.sentAt')" :supporting="sent" />
      <ListItem v-if="receipt" :headline="t('message.state')" :supporting="t(`message.tick.${receipt.tick}`)" />
      <template v-if="info && !isGroup">
        <ListItem v-for="(r, i) in recipients" :key="i" :headline="t('message.tick.delivered')" :supporting="r.delivered ? when(r.deliveredAtMs) || t('receipts.timeUnknown') : t('receipts.notYetDelivered')" data-info-delivered />
        <ListItem v-for="(r, i) in recipients" :key="`r${i}`" :headline="t('message.tick.read')" :supporting="r.read ? when(r.readAtMs) || t('receipts.timeUnknown') : t('receipts.notYetRead')" data-info-read />
      </template>
    </List>
    <List v-if="info && isGroup" :label="t('message.readBy')">
      <ListItem v-for="r in recipients" :key="r.member ?? ''" :headline="name(r.member)" :supporting="line(r)" data-info-member>
        <template #leading><Avatar :name="name(r.member)" src="" accent="slate" size="md" /></template>
      </ListItem>
    </List>
    <p v-if="info && message?.own" class="receipts__note" data-info-note>{{ info.recipients.length ? t("receipts.timesNote") : t("receipts.noReceipts") }}</p>
  </Sheet>
</template>

<style>
@layer components {
  .receipts__note {
    margin: var(--s-8) var(--s-16) var(--s-16);
    font: var(--t-body-small);
    color: var(--c-on-surface-variant);
  }
}
</style>
