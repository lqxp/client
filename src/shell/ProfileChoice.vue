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
import "@/styles/sheets.css";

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
  <div class="profile-page" data-profile-choice>
    <h1 class="profile-page__title">{{ t("shell.privacy.profile") }}</h1>
    <button type="button" class="profile-page__band m3-interactive" data-sheet="slate" data-profile="standard" data-profile-standard :aria-disabled="busy" @click="choose('standard')">
      <strong>{{ t("shell.privacy.profiles.standard") }}</strong>
      <span>{{ t("prefs.x.std1") }} {{ t("prefs.x.std2") }} {{ t("prefs.x.std3") }}</span>
    </button>
    <button type="button" class="profile-page__band m3-interactive" data-sheet="gold" data-profile="maximum" data-profile-maximum :aria-disabled="busy" @click="choose('maximum')">
      <strong>{{ t("shell.privacy.profiles.maximum") }}</strong>
      <span>{{ t("prefs.x.maxTitle") }} {{ t("prefs.x.max1") }} {{ t("prefs.x.max2") }} {{ t("prefs.x.max3") }}</span>
    </button>
    <p v-if="error" class="profile-page__error" data-sheet="red" role="alert">{{ error }}</p>
  </div>
</template>

<style>
@layer components {
  .profile-page {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--s-4);
    min-block-size: 100dvh;
  }

  .profile-page__title {
    flex: none;
    margin: 0;
    padding: var(--s-24) var(--s-24) var(--s-12);
    font-size: calc(28 * var(--t));
    font-weight: var(--sheet-bold);
  }

  .profile-page__band {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    justify-content: center;
    gap: var(--s-12);
    padding: var(--s-24);
    border: 0;
    border-radius: var(--r-large);
    font: var(--t-body-large);
    text-align: start;
  }

  .profile-page__band:focus-visible {
    outline: 3px solid currentcolor;
    outline-offset: -8px;
  }

  .profile-page__band strong {
    font-size: calc(24 * var(--t));
    font-weight: var(--sheet-bold);
  }

  .profile-page__error {
    margin: 0;
    padding: var(--s-12) var(--s-24);
  }
}
</style>
