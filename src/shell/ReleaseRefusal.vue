<script setup lang="ts">
/**
 * The running version is below the minimum the server allows
 * (`minVersion`): nothing starts. A cached or rolled-back copy must not
 * handle keys.
 */
import { useI18n } from "@/composables/useI18n";
import GateScreen from "@/shell/GateScreen.vue";
import Button from "@/ui/m3/Button.vue";
import { error } from "@/ui/icons/symbols";

defineProps<{ running: string; minimum: string | null }>();
const { t } = useI18n();

function reload(): void {
  window.location.reload();
}
</script>

<template>
  <GateScreen :title="t('shell.release.refusedTitle')" title-id="release-refusal-title" :icon="error" tone="error" role="alert" data-release="belowMinimum">
    <p v-if="minimum">{{ t("shell.release.refused", { running, minimum }) }}</p>
    <p v-else>{{ t("shell.release.refusedByConfig", { running }) }}</p>
    <p>{{ t("shell.release.refusedHint") }}</p>
    <div class="gate__actions">
      <Button @click="reload">{{ t("shell.release.reload") }}</Button>
    </div>
  </GateScreen>
</template>
