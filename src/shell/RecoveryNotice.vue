<script setup lang="ts">
/**
 * What became of the recovery words, in the existing notice card. A
 * change stays until it is put away; a backup stopped by words changed
 * elsewhere stays until the core says it runs again.
 */
import { useI18n } from "@/composables/useI18n";
import NoticeCard from "@/shell/NoticeCard.vue";
import type { RecoveryChange } from "@/qxp2/protocol";
import Button from "@/ui/m3/Button.vue";

const props = defineProps<{ change?: RecoveryChange | undefined; wordsNeeded?: boolean | undefined }>();
const emit = defineEmits<{ seen: [] }>();
const { t } = useI18n();
</script>

<template>
  <NoticeCard v-if="props.change" class="shell-banner" :tone="props.change === 'elsewhere' ? 'alarm' : 'info'" :role="props.change === 'elsewhere' ? 'alert' : 'status'" :data-recovery-change="props.change">
    <p>{{ t(`shell.recoveryChange.${props.change}`) }}</p>
    <template #actions><Button variant="text" data-recovery-seen @click="emit('seen')">{{ t("shell.ok") }}</Button></template>
  </NoticeCard>
  <NoticeCard v-if="props.wordsNeeded" class="shell-banner" role="status" data-backup-words>
    <p>{{ t("shell.recoveryChange.backupStopped") }}</p>
  </NoticeCard>
</template>
