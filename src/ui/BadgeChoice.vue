<script setup lang="ts">
/**
 * Which of the account's badges one conversation sees (a contact or a
 * group): filter chips, two at most, and the note that a rare badge may
 * identify. The container calls the core; the core refuses a third.
 * In v1 it only withdraws: the badges already shown, or nothing.
 */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import NoticeCard from "@/shell/NoticeCard.vue";
import Chip from "@/ui/m3/Chip.vue";
import BadgeIcon from "@/ui/BadgeIcon.vue";
import { badgeLabel } from "@/config/badges";
import { session } from "@/qxp2/store/session";
import { v1Scope } from "@/config/v1Scope";

const props = defineProps<{ id: string; hint: string; shown: readonly string[]; busy: boolean }>();
const emit = defineEmits<{ toggle: [badge: string, show: boolean] }>();
const { t } = useI18n();

/** At most two per conversation (the core refuses more). */
const MAX_SHOWN = 2;
/** The account's badges, and seniority, which the core issues to accounts a week old. */
const ownBadges = computed(() => (v1Scope.accountBadges ? [...new Set([...session.state.snapshot.badges, "seniority"])] : props.shown));
</script>

<template>
  <section v-if="v1Scope.accountBadges || props.shown.length" class="badge-choice" :aria-labelledby="`badges-${props.id}`" data-badge-choice>
    <h3 :id="`badges-${props.id}`" class="badge-choice__title">{{ t("shell.badgeChoice.title") }}</h3>
    <p class="settings-block__hint">{{ props.hint }}</p>
    <div class="badge-choice__chips" role="group" :aria-label="t('shell.badgeChoice.title')">
      <Chip
        v-for="badge in ownBadges"
        :key="badge"
        kind="filter"
        :selected="props.shown.includes(badge)"
        :disabled="props.busy || (!props.shown.includes(badge) && props.shown.length >= MAX_SHOWN)"
        :data-badge="badge"
        @update:selected="emit('toggle', badge, $event)"
      >
        <span class="badge-choice__label"><BadgeIcon :badge="badge" />{{ badgeLabel(t, badge) }}</span>
      </Chip>
    </div>
    <p v-if="v1Scope.accountBadges" class="settings-block__hint" data-badge-count>{{ t("shell.badgeChoice.count", { count: String(props.shown.length), max: String(MAX_SHOWN) }) }}</p>
    <NoticeCard v-if="v1Scope.accountBadges" role="note" data-badge-rare>{{ t("shell.badgeChoice.rare") }}</NoticeCard>
  </section>
</template>

<style>
@layer components {
  .badge-choice {
    display: grid;
    gap: var(--s-8);
    margin-block-start: var(--s-24);
  }

  .badge-choice__title {
    margin: 0;
    font-size: var(--t-title-small-size);
    font-weight: var(--t-title-small-weight);
    line-height: var(--t-title-small-line-height);
  }

  .badge-choice__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-8);
  }

  .badge-choice__label {
    display: inline-flex;
    align-items: center;
    gap: var(--s-4);
  }

  .badge-choice__label .badge-icon {
    inline-size: var(--t-label-large-line-height);
    block-size: var(--t-label-large-line-height);
  }
}
</style>
