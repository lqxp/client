<script setup lang="ts">
import { onMounted, provide, ref, watchEffect } from "vue";
import { useI18n } from "@/composables/useI18n";
import ReleaseRefusal from "@/shell/ReleaseRefusal.vue";
import { checkRelease, release } from "@/shell/releaseState";
import BusyCube from "@/shell/arrival/BusyCube.vue";
import CubeCanvas from "@/ui/CubeCanvas.vue";
import router from "@/router";

const i18n = useI18n();
provide("i18n", i18n);
// Screen readers pick their voice and pronunciation from the page language.
watchEffect(() => {
  document.documentElement.lang = i18n.locale.value;
});

const ready = ref(false);

onMounted(async () => {
  // The first screen is there when the cube stops: it never hands over to nothing.
  const [status] = await Promise.all([checkRelease(), router.isReady()]);
  // Below the minimum version: nothing starts.
  if (status.kind !== "belowMinimum") ready.value = true;
});
</script>

<template>
  <div class="app-shell">
    <main class="app-shell__content">
      <ReleaseRefusal v-if="release?.kind === 'belowMinimum'" :running="release.running" :minimum="release.minimum" />
      <router-view v-else-if="ready" />
      <BusyCube v-else :label="i18n.t('qxp2.loading')" />
    </main>
    <CubeCanvas />
  </div>
</template>
