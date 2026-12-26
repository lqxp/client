<script setup lang="ts">
/**
 * Outcome of an account backup restore: what came back, the
 * contacts to reconnect, and, calmly, what could not be proven.
 */
import { computed, type DeepReadonly } from "vue";
import { useI18n } from "@/composables/useI18n";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import type { ErrorCode, RestoredBackupView } from "@/qxp2/protocol";
import { errorText } from "@/shell/errors";
import { formatDay } from "@/shell/backupInvite";

const props = defineProps<{ restored: DeepReadonly<RestoredBackupView> | null; problem: ErrorCode | null }>();
const { t, locale } = useI18n();

const day = computed(() => (props.restored ? formatDay(props.restored.writtenDay, locale.value) : ""));
const problemText = computed(() => {
  if (props.problem === "notFound") return t("shell.backup.none");
  if (props.problem === "rollback") return t("shell.backup.rollback");
  return props.problem ? t("shell.backup.failed", { reason: errorText(t, props.problem) }) : "";
});
</script>

<template>
  <div v-if="restored" class="settings-block" data-backup-restored :data-freshness="restored.freshness">
    <p class="settings-block__label">{{ t("shell.backup.restored", { day }) }}</p>
    <p v-if="restored.freshness === 'unverifiable'" class="settings-block__hint" data-backup-unverifiable>{{ t("shell.backup.unverifiable", { day }) }}</p>
    <p v-else-if="restored.freshness === 'logged'" class="settings-block__hint" data-backup-logged>{{ t("shell.backup.logged", { day }) }}</p>
    <p v-if="restored.identityRestored" class="settings-block__hint">{{ t("shell.backup.identity") }}</p>
    <template v-if="restored.contacts.length">
      <p class="settings-block__hint">{{ t("shell.backup.reconnect") }}</p>
      <List segmented in-pane :label="t('shell.backup.reconnect')" data-backup-contacts>
        <ListItem v-for="(c, i) in restored.contacts" :key="i" :headline="c.displayName || t('shell.backup.noName')" :trailing-text="c.verified ? t('shell.backup.verified') : ''" />
      </List>
    </template>
  </div>
  <p v-else-if="problem" :class="problem === 'notFound' ? 'settings-block__hint' : 'settings-block__error'" :role="problem === 'notFound' ? 'status' : 'alert'" :data-backup-problem="problem">
    {{ problemText }}
  </p>
</template>
