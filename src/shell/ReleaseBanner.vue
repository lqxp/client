<script setup lang="ts">
/** Code-integrity banners: unsigned or unlogged release, newer version served. */
import { ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { release } from "@/shell/releaseState";
import NoticeCard from "@/shell/NoticeCard.vue";
import Snackbar from "@/ui/m3/Snackbar.vue";

const { t } = useI18n();
const newerOpen = ref(true);

function reload(): void {
  window.location.reload();
}
</script>

<template>
  <NoticeCard v-if="release?.kind === 'unsigned'" class="shell-banner" tone="alarm" :title="t('shell.release.unsignedTitle')" role="alert" data-release="unsigned">
    <p>{{ t("shell.release.unsigned") }}</p>
  </NoticeCard>
  <NoticeCard v-else-if="release?.kind === 'unlogged'" class="shell-banner" tone="alarm" :title="t('shell.release.unloggedTitle')" role="alert" data-release="unlogged">
    <p>{{ t("shell.release.unlogged", { version: release.info.version }) }}</p>
  </NoticeCard>
  <Snackbar
    v-else-if="release?.kind === 'ok' && release.newer"
    v-model:open="newerOpen"
    :message="t('shell.release.newer', { version: release.info.version })"
    :action="t('shell.release.reload')"
    closable
    data-release="newer"
    @action="reload"
  />
</template>
