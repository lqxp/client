<script setup lang="ts">
/** Badge grants with their names. */
import { useI18n } from "@/composables/useI18n";
import BadgeIcon from "@/ui/BadgeIcon.vue";
import { badgeLabel } from "@/config/badges";

defineProps<{ badges: readonly string[]; label: string }>();
const { t } = useI18n();
</script>

<template>
  <ul v-if="badges.length" class="badge-list" :aria-label="label" data-badges>
    <li v-for="badge in badges" :key="badge" :data-badge="badge">
      <BadgeIcon :badge="badge" />
      <span>{{ badgeLabel(t, badge) }}</span>
    </li>
  </ul>
</template>

<style>
@layer components {
  .badge-list {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-4) var(--s-12);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .badge-list li {
    display: flex;
    align-items: center;
    gap: var(--s-4);
  }
}
</style>
