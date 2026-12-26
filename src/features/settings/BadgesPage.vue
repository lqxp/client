<script setup lang="ts">
/**
 * Settings → Badges (DESIGN-SPEC 6.6): every badge of the set,
 * trust first, each with what it proves and its state. "Not held" is greyed
 * and also says so with a lock and text, never by colour alone.
 */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import BadgeIcon from "@/ui/BadgeIcon.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { info, lock, palette, visibility, verifiedUser } from "@/ui/icons/symbols";
import { badgeFamily, badgeLabel, badgeProof } from "@/config/badges";
import type { BadgeCard } from "./types";

const props = defineProps<{ badges: readonly BadgeCard[] }>();
const { t } = useI18n();
const trust = computed(() => props.badges.filter((b) => badgeFamily(b.id) === "trust"));
const expression = computed(() => props.badges.filter((b) => badgeFamily(b.id) === "expression"));
const held = computed(() => expression.value.filter((b) => b.state !== "notHeld" && b.state !== "reserved").length);
</script>

<template>
  <div class="settings-pane__body is-wide" data-badges-page>
    <div class="settings-pane__head">
      <h2 class="settings-pane__title">{{ t("prefs.section.badges") }}</h2>
    </div>
    <p class="badges-page__intro">{{ t("prefs.badges.intro") }}</p>

    <section v-for="group in [{ id: 'trust', icon: verifiedUser, list: trust, note: t('prefs.badges.trustNote') }, { id: 'expression', icon: palette, list: expression, note: t('prefs.badges.held', { held: String(held), total: String(expression.length) }) }]" :key="group.id" class="badges-page__group" :aria-labelledby="`badges-${group.id}`">
      <div class="badges-page__group-head">
        <MaterialSymbol class="m3-icon" :icon="group.icon" />
        <h3 :id="`badges-${group.id}`" class="badges-page__group-title">{{ t(`prefs.badges.${group.id}`) }}</h3>
        <span class="badges-page__note">{{ group.note }}</span>
      </div>
      <ul class="badges-page__grid">
        <li v-for="badge in group.list" :key="badge.id" :class="['badges-page__card', { 'is-off': badge.state === 'notHeld' }]" :data-badge-card="badge.id">
          <BadgeIcon class="badges-page__art" :badge="badge.id" />
          <span class="badges-page__name">{{ badgeLabel(t, badge.id) }}</span>
          <span class="badges-page__proof">{{ badgeProof(t, badge.id) }}</span>
          <span v-if="badge.state === 'shown'" class="badges-page__chip"><MaterialSymbol class="m3-icon" :icon="visibility" />{{ t("prefs.badges.shown", { count: String(badge.shownIn) }) }}</span>
          <span v-else-if="badge.state === 'notHeld' || badge.state === 'reserved'" class="badges-page__state"><MaterialSymbol class="m3-icon" :icon="lock" />{{ t(`prefs.badges.${badge.state}`) }}</span>
          <span v-else class="badges-page__state">{{ t(`prefs.badges.${badge.state}`) }}</span>
        </li>
      </ul>
    </section>

    <p class="badges-page__rare"><MaterialSymbol class="m3-icon" :icon="info" /><span><b>{{ t("prefs.badges.rareTitle") }}</b> {{ t("prefs.badges.rareBody") }}</span></p>
  </div>
</template>

<style>
@layer components {
  .badges-page__intro {
    max-inline-size: 60ch;
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .badges-page__group {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
  }

  .badges-page__group-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-8);
    color: var(--c-on-surface);
  }

  .badges-page__group-title {
    flex: 1 1 auto;
    margin: 0;
    font: var(--t-title-medium);
  }

  .badges-page__note {
    color: var(--c-on-surface-variant);
    font: var(--t-label-medium);
  }

  .badges-page__grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--s-12);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .badges-page__card {
    min-inline-size: 0;
    overflow-wrap: anywhere;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-4);
    padding: var(--s-20) var(--s-12);
    border-radius: var(--r-extra-large);
    background-color: var(--card);
    color: var(--c-on-surface);
    text-align: center;
  }

  .badges-page__art {
    inline-size: var(--s-48);
    block-size: var(--s-48);
    margin-block-end: var(--s-8);
  }

  .badges-page__card.is-off .badges-page__art {
    opacity: 0.45;
    filter: grayscale(1);
  }

  .badges-page__name {
    font: var(--t-title-small);
  }

  .badges-page__proof,
  .badges-page__state {
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }

  .badges-page__state,
  .badges-page__chip {
    display: inline-flex;
    align-items: center;
    gap: var(--s-4);
    max-inline-size: 100%;
    margin-block-start: var(--s-8);
  }

  .badges-page__chip {
    padding: var(--s-2) var(--s-8);
    border-radius: var(--r-full);
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
    font: var(--t-label-medium);
  }

  .badges-page__state .m3-icon,
  .badges-page__chip .m3-icon {
    inline-size: var(--s-16);
    block-size: var(--s-16);
  }

  .badges-page__rare {
    display: flex;
    align-items: flex-start;
    gap: var(--s-12);
    margin: 0;
    padding: var(--s-16) var(--s-20);
    border-radius: var(--r-extra-large);
    background-color: var(--card);
    color: var(--c-on-surface);
    font: var(--t-body-medium);
  }

  @media (width < 840px) {
    .badges-page__grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
}
</style>
