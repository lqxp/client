<script setup lang="ts">
/**
 * In place of the message field while a hit is read on a phone: the search,
 * where one is, the newer hit and, as the round button, the older one:
 * searching goes back in time. The cross gives the field back.
 */
import { computed } from "vue";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { close, keyboardArrowDown } from "@/ui/icons/symbols";
import { useI18n } from "@/composables/useI18n";
import { closeFind, find, step } from "./find";
import { place } from "./place";

const { t, locale } = useI18n();
const words = computed(() => find.used.text || (find.used.kind ? t(`sharedMedia.tab.${find.used.kind}`) : ""));
</script>

<template>
  <div class="find-jump" role="search" :aria-label="t('chatList.search')" data-search-jump>
    <div class="find-jump__field">
      <IconButton :icon="close" :label="t('chatList.closeSearch')" @click="closeFind" />
      <span class="find-jump__words m3-ellipsis">{{ words }}</span>
      <span class="find-jump__place" role="status" data-search-place>{{ place(t, locale) }}</span>
      <IconButton :icon="keyboardArrowDown" :label="t('msgSearch.newer')" :disabled="find.at === 0" data-search-newer @click="step(-1)" />
    </div>
    <button type="button" class="find-jump__older m3-interactive m3-ring" :aria-label="t('msgSearch.older')" :disabled="find.at === find.hits.length - 1" data-search-older @click="step(1)">
      <span class="m3-state motion-state" aria-hidden="true"></span><MaterialSymbol class="m3-icon is-up" :icon="keyboardArrowDown" />
    </button>
  </div>
</template>
