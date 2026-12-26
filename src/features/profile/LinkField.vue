<script setup lang="ts">
/** A link being written: its address, then its name where the core keeps one. The real site is always shown. */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { close, link as linkIcon } from "@/ui/icons/symbols";
import { siteOf } from "./types";

const props = defineProps<{ url: string; name?: string; index: number }>();
const emit = defineEmits<{ url: [value: string]; name: [value: string]; remove: [] }>();
const { t } = useI18n();
const left = ref(false);
const site = computed(() => siteOf(props.url));
const bad = computed(() => left.value && props.url.trim() !== "" && !site.value);
</script>

<template>
  <span class="link-field">
    <MaterialSymbol class="m3-icon" :icon="linkIcon" />
    <span class="link-field__lines">
      <input class="link-field__input" type="url" dir="ltr" :value="url" placeholder="https://" autocomplete="off" spellcheck="false" :aria-label="t('profileEditor.link', { n: String(index) })" :aria-invalid="bad || undefined" data-profile-link @input="emit('url', ($event.target as HTMLInputElement).value)" @blur="left = true" />
      <input v-if="name !== undefined" class="link-field__input" :value="name" dir="auto" :placeholder="t('profileBlocks.linkName')" :aria-label="t('profileBlocks.linkName')" @input="emit('name', ($event.target as HTMLInputElement).value)" />
      <small v-if="site" class="link-field__site">{{ site }}</small>
      <small v-if="bad" class="link-field__site">{{ t("profileEditor.problem.link") }}</small>
    </span>
    <IconButton variant="standard" size="xs" :icon="close" :label="t('profileEditor.linkRemove', { n: String(index) })" @click="emit('remove')" />
  </span>
</template>

<style>
@layer components {
  .link-field {
    display: flex;
    align-items: center;
    gap: var(--s-12);
    min-inline-size: 0;
    --_icon: var(--s-20);
  }

  .link-field__lines {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-inline-size: 0;
    border-block-end: 1px solid currentColor;
  }

  .link-field__lines .link-field__input {
    min-inline-size: 0;
    inline-size: 100%;
    min-block-size: var(--s-32);
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
  }

  .link-field__input::placeholder {
    color: inherit;
  }

  .link-field__site {
    font: var(--t-body-small);
    overflow-wrap: anywhere;
  }
}
</style>
