<script setup lang="ts">
/** Security alarms raised by the core: always visible until dismissed. */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { session, type AlarmEntry } from "@/qxp2/store/session";
import { isKeyAlarm } from "@/qxp2/protocol";
import NoticeCard from "@/shell/NoticeCard.vue";
import Button from "@/ui/m3/Button.vue";

const { t } = useI18n();
const state = session.state;
const resuming = ref(false);

/** What opening the account repaired and lost, shown once for each account opened. */
const repairs = computed(() => {
  const { repaired, lostMessages, unreadablePages } = state.snapshot.vault.repairs;
  return [
    ...(repaired ? [t("shell.repairs.repaired", { count: String(repaired) })] : []),
    ...(lostMessages ? [t("shell.repairs.lost", { count: String(lostMessages) })] : []),
    ...(unreadablePages ? [t("shell.repairs.pages", { count: String(unreadablePages) })] : [])
  ];
});
const repairsRead = ref<string | null>(null);

/** Alarms about one contact name it while the contact is still known. */
function alarmText(alarm: AlarmEntry): string {
  const contact = state.snapshot.contacts.find((c) => c.conversation === alarm.conversation);
  const name = contact ? contact.displayName || t("qxp2.unnamed") : null;
  if (alarm.kind === "message-withheld") return name === null ? t("qxp2.alarm.withheldUnnamed") : t("qxp2.alarm.kinds.message-withheld", { name });
  if (name !== null && isKeyAlarm(alarm.kind)) return t(`qxp2.alarm.named.${alarm.kind}`, { name });
  return t(`qxp2.alarm.kinds.${alarm.kind}`);
}

async function resumeFeed(): Promise<void> {
  resuming.value = true;
  try {
    await session.acknowledgeFeedSplitView();
  } finally {
    resuming.value = false;
  }
}
</script>

<template>
  <NoticeCard v-if="state.snapshot.feedSplitView" class="shell-banner" tone="alarm" :title="t('qxp2.alarm.splitView.title')" role="alert" data-feed-split-view>
    <p>{{ t("qxp2.alarm.splitView.body") }}</p>
    <template #actions><Button variant="text" :disabled="resuming" @click="resumeFeed">{{ t("qxp2.alarm.splitView.resume") }}</Button></template>
  </NoticeCard>
  <NoticeCard v-if="state.alarms.length" class="shell-banner" tone="alarm" :title="t('qxp2.alarm.title')" role="alert" data-alarms>
    <ul>
      <li v-for="alarm in state.alarms" :key="`${alarm.atMs}-${alarm.kind}-${alarm.conversation ?? ''}`" :data-alarm="alarm.kind">{{ alarmText(alarm) }}</li>
    </ul>
    <template #actions><Button variant="text" @click="session.dismissAlarms()">{{ t("qxp2.alarm.dismiss") }}</Button></template>
  </NoticeCard>
  <NoticeCard v-if="repairs.length && repairsRead !== state.snapshot.vault.account" class="shell-banner" :title="t('shell.repairs.title')" role="status" data-repairs>
    <ul>
      <li v-for="line in repairs" :key="line">{{ line }}</li>
    </ul>
    <template #actions><Button variant="text" @click="repairsRead = state.snapshot.vault.account">{{ t("shell.ok") }}</Button></template>
  </NoticeCard>
  <NoticeCard v-if="state.lost" class="shell-banner" role="status"><p>{{ t("qxp2.lost") }}</p></NoticeCard>
</template>
