<script setup lang="ts">
/** The picture behind the lock: who can see it is said above the button that chooses it. */
import { ref, useTemplateRef } from "vue";
import { useI18n } from "@/composables/useI18n";
import HugeRow from "@/features/settings/HugeRow.vue";
import LockScreen from "@/shell/LockScreen.vue";
import { errorText } from "@/shell/errors";
import { loadLockPicture, lockPicture, LockPictureError, removeLockPicture, saveLockPicture } from "@/qxp2/lockPicture";
import { image } from "@/ui/icons/symbols";
import Sheet from "@/ui/m3/Sheet.vue";

const { t } = useI18n();
const x = (key: string) => t(`prefs.x.${key}`);
const open = ref(false);
const busy = ref(false);
const error = ref("");
const picker = useTemplateRef<HTMLInputElement>("picker");
void loadLockPicture();

async function run(task: () => Promise<void>): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    await task();
  } catch (err) {
    error.value = err instanceof LockPictureError ? x(err.reason === "tooLarge" ? "pictureHeavy" : "pictureBad") : errorText(t, "storage");
  } finally {
    busy.value = false;
  }
}
function picked(event: Event): void {
  if (!(event.target instanceof HTMLInputElement)) return;
  const file = event.target.files?.[0];
  event.target.value = "";
  if (file) void run(() => saveLockPicture(file));
}
</script>

<template>
  <HugeRow :icon="image" :label="x('picture')" :value="x(lockPicture ? 'pictureChosen' : 'noneF')" data-lock-picture @click="open = true" />
  <Sheet :open="open" :title="x('picture')" data-lock-picture-sheet @close="open = false">
    <div class="lock-picture huge__choices">
      <div v-if="lockPicture" class="lock-picture__shown" role="img" :aria-label="x('picturePreview')"><LockScreen preview inert aria-hidden="true" /></div>
      <p>{{ x(lockPicture ? "pictureShown" : "pictureWarn") }}</p>
      <p v-if="!lockPicture">{{ x("picturePlain") }}</p>
      <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
      <input ref="picker" type="file" accept="image/*" hidden data-lock-picture-input @change="picked" />
      <button type="button" class="huge-button is-main" :disabled="busy" data-lock-picture-choose @click="picker?.click()">{{ x(lockPicture ? "pictureChange" : "pictureChoose") }}</button>
      <button v-if="lockPicture" type="button" class="huge-button" :disabled="busy" data-lock-picture-remove @click="run(removeLockPicture)">{{ x("remove") }}</button>
    </div>
  </Sheet>
</template>

<style>
@layer components {
  .lock-picture p {
    margin: 0;
    font: 600 calc(16 * var(--t)) / 1.35 var(--font);
  }

  /* The lock itself, drawn at its size for a phone and made small. */
  .lock-picture__shown {
    position: relative;
    inline-size: calc(195 * var(--u));
    block-size: calc(400 * var(--u));
    margin-inline: auto;
    overflow: hidden;
    border-radius: calc(20 * var(--u));
  }

  .lock-picture__shown > .lock {
    position: absolute;
    inline-size: 200%;
    block-size: 200%;
    scale: 0.5;
    transform-origin: 0 0;
  }
}
</style>
