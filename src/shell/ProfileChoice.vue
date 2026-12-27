<script setup lang="ts">
/**
 * The privacy profile is chosen on this device before any conversation is
 * shown. The arrival's pieces and the words of Settings: Standard is
 * the page's button, Maximum the other way, with what it costs said above.
 */
import { ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import type { PrivacyProfile } from "@/qxp2/protocol";
import PilePage from "@/shell/arrival/PilePage.vue";
import PileWay from "@/shell/arrival/PileWay.vue";

const { t } = useI18n();
const busy = ref(false);
const error = ref("");

async function choose(profile: PrivacyProfile): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await session.settings.applyProfile(profile);
    await session.refresh();
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="arrival-stack">
    <PilePage :title="t('shell.privacy.profile')" title-id="profile-title" kind="short" ground="slate" :error="error" data-profile-choice @submit="choose('standard')">
      <p><strong>{{ t("shell.privacy.profiles.maximum") }}</strong>: {{ t("prefs.x.maxTitle") }} {{ t("prefs.x.max1") }} {{ t("prefs.x.max2") }} {{ t("prefs.x.max3") }}</p>
      <template #main><button class="pile__main" type="submit" :aria-disabled="busy" data-profile-standard>{{ t("shell.privacy.profiles.standard") }}</button></template>
      <template #ways><PileWay ground="gold" data-profile-maximum @click="choose('maximum')">{{ t("shell.privacy.profiles.maximum") }}</PileWay></template>
    </PilePage>
  </div>
</template>
