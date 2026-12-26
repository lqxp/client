<script setup lang="ts">
/**
 * One destination of a navigation bar or rail: the icon in an active
 * indicator pill, the label beside it (horizontal) or under it (vertical);
 * a label fades in at its new place when the rail opens or closes.
 * The badge count is read as part of the name.
 */
import { computed } from "vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import MotionTransition from "@/ui/motion/MotionTransition.vue";
import Badge from "./Badge.vue";
import type { NavItem } from "./types";
import { useI18n } from "@/composables/useI18n";
import "./m3.css";

const props = defineProps<{ item: NavItem; active: boolean; layout: "vertical" | "horizontal" }>();
const emit = defineEmits<{ select: [id: string] }>();
const { t } = useI18n();
/** The old label leaves at once: kept while it faded, it took room at its old place. */
const gone = (_el: Element, done: () => void): void => done();

const badgeText = computed(() => {
  const badge = props.item.badge;
  if (badge === undefined) return "";
  return badge === "dot" ? t("m3.badgeNew") : t("m3.badgeCount", { count: String(badge) });
});
</script>

<template>
  <button
    type="button"
    :aria-current="props.active ? 'page' : undefined"
    :class="['m3-nav-item', 'm3-interactive', `m3-nav-item--${props.layout}`, { 'is-active': props.active }]"
    @click="emit('select', props.item.id)"
  >
    <span class="m3-nav-item__indicator m3-ring motion-state">
      <span class="m3-nav-item__pill motion-state" aria-hidden="true"></span>
      <span class="m3-state motion-state" aria-hidden="true"></span>
      <MaterialSymbol class="m3-icon" :icon="props.item.icon" :filled="props.active" />
      <Badge v-if="props.item.badge !== undefined" class="m3-nav-item__badge" :count="props.item.badge === 'dot' ? undefined : props.item.badge" />
      <MotionTransition kind="fade" @leave="gone"><span v-if="props.layout === 'horizontal'" class="m3-nav-item__label">{{ props.item.label }}</span></MotionTransition>
    </span>
    <MotionTransition kind="fade" @leave="gone"><span v-if="props.layout === 'vertical'" class="m3-nav-item__label">{{ props.item.label }}</span></MotionTransition>
    <span v-if="badgeText" class="m3-visually-hidden">{{ badgeText }}</span>
  </button>
</template>

<style>
@layer primitives {
  .m3-nav-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--nav-bar-gap);
    min-inline-size: var(--target-min);
    min-block-size: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-on-surface-variant);
    font-family: var(--font);
    font-size: var(--t-label-medium-size);
    font-weight: var(--t-label-medium-weight);
    line-height: var(--t-label-medium-line-height);
    --_icon: var(--nav-bar-icon);
  }

  .m3-nav-item.is-active {
    color: var(--c-secondary);
    font-weight: var(--t-label-medium-weight-emphasized);
  }

  .m3-nav-item__indicator {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--nav-bar-gap);
    box-sizing: border-box;
    min-inline-size: var(--nav-bar-indicator-width);
    block-size: var(--nav-bar-indicator-height);
    border-radius: var(--r-full);
    color: var(--c-on-surface-variant);
  }

  .m3-nav-rail .m3-nav-item--horizontal {
    font-size: var(--t-label-large-size);
    line-height: var(--t-label-large-line-height);
  }

  .m3-nav-item--horizontal .m3-nav-item__indicator {
    block-size: var(--nav-bar-horizontal-height);
    padding-inline: var(--nav-bar-horizontal-pad);
    color: inherit;
  }

  .m3-nav-item.is-active .m3-nav-item__indicator {
    color: var(--c-on-secondary-container);
  }

  /* The pill grows from the centre when the destination becomes active. */
  .m3-nav-item__pill {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background-color: var(--c-secondary-container);
    opacity: 0;
    scale: 0.5 1;
  }

  .m3-nav-item.is-active .m3-nav-item__pill {
    opacity: 1;
    scale: 1;
  }

  .m3-nav-item .m3-icon,
  .m3-nav-item__label {
    position: relative;
  }

  .m3-nav-item__badge {
    position: absolute;
    inset-block-start: var(--s-4);
    inset-inline-start: calc(50% + var(--s-8));
  }

  .m3-nav-item__badge.m3-badge--large {
    inset-block-start: var(--s-2);
    inset-inline-start: calc(50% + var(--s-4));
  }

  .m3-nav-item--horizontal .m3-nav-item__badge {
    inset-inline-start: calc(var(--nav-bar-horizontal-pad) + var(--nav-bar-icon) - var(--s-4));
  }
}
</style>
