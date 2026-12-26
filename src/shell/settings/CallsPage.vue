<script setup lang="ts">
/** Appels et audio: the one choice the web has, how voice messages sound. */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import HugeBubbles from "@/features/settings/HugeBubbles.vue";
import { mic } from "@/ui/icons/symbols";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import LivePreview from "./LivePreview.vue";
import { useAccountSettings } from "./accountSettings";

const open = defineModel<string>("open", { required: true });
defineEmits<{ back: [] }>();
const { t } = useI18n();
const { view, busy, error, change } = useAccountSettings();
const rates = computed(() => [{ value: "kbps16" as const, label: t("prefs.x.voiceLight") }, { value: "kbps24" as const, label: t("prefs.x.voiceBetter") }]);
</script>

<template>
  <HugeBubbles v-model:open="open" page="calls" sheet="red" fill :title="t('prefs.section.calls')" :subjects="[{ id: 'voice', label: t('prefs.x.voice'), sheet: 'steel', edge: 'top', icon: mic }]" @back="$emit('back')">
    <template #voice>
      <div class="huge__pair">
        <LivePreview />
        <div class="huge__choices">
          <h3>{{ t("prefs.x.voice") }}</h3>
          <ChoiceGroup v-if="view" class="is-stack" :model-value="view.account.voiceBitrate" :options="rates" :label="t('prefs.x.voice')" :disabled="busy" data-voice-bitrate @update:model-value="change('voiceBitrate', $event)" />
          <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
        </div>
      </div>
    </template>
  </HugeBubbles>
</template>
