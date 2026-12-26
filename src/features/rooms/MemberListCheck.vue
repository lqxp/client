<script setup lang="ts">
/**
 * The member-list check: 6 words over every device of every member,
 * read aloud with other members. Same words, same people and devices; other
 * words, someone sees a member or a device the others do not. The words
 * come with the detail, so they change on screen when someone joins or leaves.
 */
import { ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { chevronRight, group as groupIcon } from "@/ui/icons/symbols";

defineProps<{ fingerprint: { readonly words: readonly string[]; readonly epoch: number } }>();
const { t } = useI18n();
const open = ref(false);
</script>

<template>
  <div class="settings-block member-list-check" data-member-list-check>
    <button type="button" class="huge-row m3-interactive" :aria-expanded="open" data-member-list-check-open @click="open = !open">
      <MaterialSymbol class="m3-icon" :icon="groupIcon" /><span class="huge-row__label">{{ t("groupTrust.listCheck") }}</span><MaterialSymbol class="m3-icon" :icon="chevronRight" />
    </button>
    <template v-if="open">
      <p>{{ t("groupTrust.listCheckExplain") }}</p>
      <ol class="verify__grid verify__words member-list-check__words" :aria-label="t('groupTrust.listCheck')" data-member-list-words lang="en">
        <li v-for="(word, i) in fingerprint.words" :key="i">{{ word }}</li>
      </ol>
      <p class="settings-block__hint" data-member-list-epoch>{{ t("groupTrust.listCheckEpoch", { epoch: String(fingerprint.epoch) }) }}</p>
    </template>
  </div>
</template>

<style>
@layer components {
  /* Three in a row for its 6 words, fewer where a word has no room (see VerifyPane). */
  .verify__grid.member-list-check__words {
    grid-template-columns: repeat(auto-fit, minmax(max(6.5rem, (100% - 2 * var(--s-8)) / 3), 1fr));
  }
}
</style>
