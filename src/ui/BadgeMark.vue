<script setup lang="ts">
/**
 * A badge next to a name: the plain icon. From medium windows, hovering or
 * focusing it shows a rich tooltip (name, kind, what it proves); on a phone
 * a long press or a tap opens the same in a bottom sheet.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import BadgeIcon from "@/ui/BadgeIcon.vue";
import Tooltip from "@/ui/m3/Tooltip.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import { COMPACT_WINDOW } from "@/ui/m3/sheetStops";
import { badgeFamily, badgeLabel, badgeProof } from "@/config/badges";
import { v1Scope } from "@/config/v1Scope";

const props = withDefaults(defineProps<{ badge: string; small?: boolean }>(), { small: false });
const { t } = useI18n();
const sheetOpen = ref(false);
const name = computed(() => badgeLabel(t, props.badge));
const about = computed(() => `${t(`badgeKind.${badgeFamily(props.badge)}`)}. ${badgeProof(t, props.badge)}`);

function openSheet(): void {
  if (typeof matchMedia === "function" && matchMedia(COMPACT_WINDOW).matches) sheetOpen.value = true;
}
</script>

<template>
  <Tooltip v-if="v1Scope.accountBadges" :subhead="name" :text="about">
    <template #default="{ describedby }">
      <button type="button" class="badge-mark" :aria-label="name" :aria-describedby="describedby" :data-badge="badge" @click="openSheet" @contextmenu.prevent="openSheet">
        <BadgeIcon :badge="props.badge" :small="props.small" />
      </button>
    </template>
  </Tooltip>
  <Sheet :open="v1Scope.accountBadges && sheetOpen" :title="name" @close="sheetOpen = false">
    <p class="badge-mark__about"><BadgeIcon :badge="badge" />{{ about }}</p>
  </Sheet>
</template>

<style>
@layer components {
  .badge-mark {
    display: inline-grid;
    place-items: center;
    /* A 24 px target (WCAG 2.5.8) around a 16 px mark, without moving the name beside it. */
    min-inline-size: 24px;
    min-block-size: 24px;
    margin: calc(var(--s-4) * -1);
    cursor: help;
  }

  .badge-mark:focus-visible {
    outline: var(--focus-width) solid var(--c-secondary);
    border-radius: var(--r-extra-small);
  }

  .badge-mark__about {
    display: flex;
    align-items: flex-start;
    gap: var(--s-12);
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }
}
</style>
