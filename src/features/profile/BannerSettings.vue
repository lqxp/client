<script setup lang="ts">
/**
 * Our banner, on the profile page itself: what contacts see (sharp, then
 * melting into the page), with icon buttons to choose or remove it. The page
 * crops and encodes the picked file and saves it with the rest.
 */
import { useTemplateRef } from "vue";
import { useI18n } from "@/composables/useI18n";
import IconButton from "@/ui/m3/IconButton.vue";
import { deleteSymbol, photoCamera } from "@/ui/icons/symbols";
import { BANNER_ASPECT } from "@/features/profile/bannerImage";
import "./profileTalk.css";

const props = withDefaults(defineProps<{ src?: string; disabled?: boolean }>(), { src: "", disabled: false });
const emit = defineEmits<{ pick: [file: File]; remove: [] }>();
const { t } = useI18n();
const input = useTemplateRef<HTMLInputElement>("input");

function picked(event: Event): void {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  const file = target.files?.[0];
  target.value = "";
  if (file) emit("pick", file);
}
</script>

<template>
  <div class="banner-settings" data-banner-settings>
    <div class="profile-card__banner banner-settings__preview" :style="{ aspectRatio: BANNER_ASPECT }" :data-banner-preview="props.src ? 'image' : 'none'">
      <template v-if="props.src"><img v-for="n in 2" :key="`${n} ${props.src}`" class="motion-appear" :src="props.src" alt="" /></template>
    </div>
    <span class="banner-settings__tools">
      <IconButton variant="tonal" size="s" :icon="photoCamera" :label="props.src ? t('profileEditor.banner.change') : t('profileEditor.banner.choose')" :disabled="props.disabled" data-banner-pick @click="input?.click()" />
      <IconButton v-if="props.src" variant="tonal" size="s" :icon="deleteSymbol" :label="t('profileEditor.banner.remove')" :disabled="props.disabled" data-banner-remove @click="emit('remove')" />
    </span>
    <input ref="input" class="m3-visually-hidden" type="file" accept="image/*" tabindex="-1" aria-hidden="true" data-banner-input @change="picked" />
  </div>
</template>

<style>
@layer components {
  .banner-settings {
    position: relative;
  }

  .banner-settings .banner-settings__preview {
    border-radius: var(--r-extra-large);
  }

  .banner-settings .banner-settings__preview > img {
    block-size: 100%;
  }

  .banner-settings__tools {
    position: absolute;
    inset: var(--s-12) var(--s-12) auto auto;
    z-index: 1;
    display: flex;
    gap: var(--s-8);
  }
}
</style>
