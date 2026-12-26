<script setup lang="ts">
/** What the chats list says above its rows: a restored backup, the network, the offer to turn notifications on. */
import { useI18n } from "@/composables/useI18n";
import { session } from "@/qxp2/store/session";
import BackupRestoreResult from "@/shell/BackupRestoreResult.vue";
import NetworkStatus from "@/shell/NetworkStatus.vue";
import NoticeCard from "@/shell/NoticeCard.vue";
import { dismissPrompt, promptWanted } from "@/shell/notifications";
import Button from "@/ui/m3/Button.vue";

const props = defineProps<{ notificationsOn: boolean; /** The pile of sheets says it itself. */ hideNetwork?: boolean }>();
const emit = defineEmits<{ turnOn: [] }>();
const { t } = useI18n();
const state = session.state;
</script>

<template>
  <div class="chat__notices">
    <NoticeCard v-if="state.restore" :title="t('shell.backup.noticeTitle')" role="status" data-restore-notice>
      <BackupRestoreResult :restored="state.restore.restored" :problem="state.restore.problem" />
      <template #actions><Button variant="text" @click="session.dismissRestore()">{{ t("shell.backup.ok") }}</Button></template>
    </NoticeCard>
    <NetworkStatus v-if="!props.hideNetwork" />
    <NoticeCard v-if="promptWanted && !props.notificationsOn" role="region" :aria-label="t('shell.notifications.prompt')" data-notify-prompt>
      <p>{{ t("shell.notifications.prompt") }}</p>
      <template #actions>
        <Button variant="text" @click="dismissPrompt">{{ t("shell.notifications.notNow") }}</Button>
        <Button variant="filled" data-notify-on @click="emit('turnOn')">{{ t("shell.notifications.turnOn") }}</Button>
      </template>
    </NoticeCard>
  </div>
</template>

<style>
@layer components {
  .chat__notices {
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
    margin-inline: var(--s-12);
  }

  .chat__notices:not(:empty) {
    margin-block-end: var(--s-12);
  }
}
</style>
