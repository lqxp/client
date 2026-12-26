<script setup lang="ts">
/**
 * List item with one to three lines. `interactive` makes the text part a
 * button (the `click` event); the trailing slot stays outside it, so a
 * switch or an icon button there is its own control. `icon` puts a round
 * coloured leading icon (settings rows), `chevron` an arrow at the end of a
 * row that opens something. In a segmented list the corners round further
 * on hover, focus and selection.
 */
import { computed } from "vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { chevronRight } from "@/ui/icons/symbols";
import type { SymbolPaths } from "@/ui/icons/symbols";
import type { ListTone } from "./types";
import "./m3.css";

const props = withDefaults(
  defineProps<{
    headline: string;
    supporting?: string;
    overline?: string;
    trailingText?: string;
    icon?: SymbolPaths | undefined;
    tone?: ListTone;
    chevron?: boolean;
    interactive?: boolean;
    selected?: boolean;
    disabled?: boolean;
    /** In a list of role menu: an entry of that menu. */
    menu?: boolean;
  }>(),
  { supporting: "", overline: "", trailingText: "", icon: undefined, tone: "secondary", chevron: false, interactive: false, selected: false, disabled: false, menu: false },
);
const emit = defineEmits<{ click: [] }>();
const lines = computed(() => (props.overline ? 3 : props.supporting ? 2 : 1));
</script>

<template>
  <li :role="props.menu ? 'none' : undefined" :class="['m3-list-item', 'motion-state', 'motion-standard', `m3-list-item--lines-${lines}`, { 'is-selected': props.selected, 'is-interactive': props.interactive, 'is-disabled': props.disabled }]">
    <component
      :is="props.interactive ? 'button' : 'div'"
      :type="props.interactive ? 'button' : undefined"
      :role="props.menu ? 'menuitem' : undefined"
      :disabled="props.interactive ? props.disabled : undefined"
      :aria-current="props.interactive && props.selected ? 'true' : undefined"
      :class="['m3-list-item__main', { 'm3-interactive m3-ring-in': props.interactive }]"
      @click="props.interactive && emit('click')"
    >
      <span v-if="props.interactive" class="m3-state motion-state" aria-hidden="true"></span>
      <span v-if="props.icon" :class="['m3-list-item__lead', 'motion-state', `m3-list-item__lead--${props.tone}`]"><MaterialSymbol class="m3-icon" :icon="props.icon" /></span>
      <span v-else-if="$slots.leading" class="m3-list-item__leading"><slot name="leading" /></span>
      <span class="m3-list-item__text">
        <span v-if="props.overline" class="m3-list-item__overline">{{ props.overline }}</span>
        <span class="m3-list-item__headline">{{ props.headline }}</span>
        <span v-if="props.supporting" class="m3-list-item__supporting">{{ props.supporting }}</span>
      </span>
      <span v-if="props.trailingText" class="m3-list-item__trailing-text">{{ props.trailingText }}</span>
      <MaterialSymbol v-if="props.chevron" class="m3-icon m3-list-item__chevron" :icon="chevronRight" />
    </component>
    <span v-if="$slots.trailing" class="m3-list-item__trailing"><slot name="trailing" /></span>
  </li>
</template>

<style>
@layer primitives {
  .m3-list-item {
    position: relative;
    display: flex;
    align-items: center;
    padding-inline-end: var(--list-pad);
    border-radius: var(--r-none);
    color: var(--c-on-surface);
    font-family: var(--font);
    --_icon: var(--list-icon);
  }

  .m3-list-item__lead {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: var(--list-lead);
    block-size: var(--list-lead);
    border-radius: var(--r-full);
    --_icon: var(--list-lead-icon);
  }

  .m3-list-item__lead--primary { background-color: var(--c-primary-container); color: var(--c-on-primary-container); }
  .m3-list-item__lead--secondary { background-color: var(--c-secondary-container); color: var(--c-on-secondary-container); }
  .m3-list-item__lead--tertiary { background-color: var(--c-tertiary-container); color: var(--c-on-tertiary-container); }
  .m3-list-item__lead--success { background-color: var(--c-success-container); color: var(--c-on-success-container); }
  .m3-list-item__lead--warning { background-color: var(--c-warning-container); color: var(--c-on-warning-container); }
  .m3-list-item__lead--error { background-color: var(--c-error-container); color: var(--c-on-error-container); }

  .m3-list-item.is-selected .m3-list-item__lead {
    background-color: var(--c-primary);
    color: var(--c-on-primary);
  }

  .m3-list-item__chevron {
    color: var(--c-on-surface-variant);
  }

  .m3-list-item__main {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    align-self: stretch;
    gap: var(--list-gap);
    min-inline-size: 0;
    min-block-size: var(--list-one-line);
    box-sizing: border-box;
    margin: 0;
    padding: var(--list-pad-block) 0 var(--list-pad-block) var(--list-pad);
    border: 0;
    border-radius: inherit;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
  }

  .m3-list-item--lines-2 .m3-list-item__main { min-block-size: var(--list-two-line); }
  .m3-list-item--lines-3 .m3-list-item__main { min-block-size: var(--list-three-line); align-items: flex-start; }

  .m3-list-item__leading,
  .m3-list-item__trailing {
    display: flex;
    flex: none;
    align-items: center;
    color: var(--c-on-surface-variant);
  }

  .m3-list-item__trailing {
    margin-inline-start: var(--list-gap);
  }

  .m3-list-item__text {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-inline-size: 0;
  }

  .m3-list-item__headline,
  .m3-list-item__supporting {
    overflow-wrap: anywhere;
  }

  .m3-list-item__headline {
    font-size: var(--t-body-large-size);
    line-height: var(--t-body-large-line-height);
  }

  .m3-list-item__supporting,
  .m3-list-item__overline {
    color: var(--c-on-surface-variant);
    font-size: var(--t-body-medium-size);
    line-height: var(--t-body-medium-line-height);
  }

  .m3-list-item__trailing-text {
    color: var(--c-on-surface-variant);
    font-size: var(--t-label-large-size);
    font-weight: var(--t-label-large-weight);
    line-height: var(--t-label-large-line-height);
  }

  .m3-list-item__overline {
    font-size: var(--t-label-small-size);
    line-height: var(--t-label-small-line-height);
  }

  /* Up to three lines (M3 three-line items): a hint reads whole on a phone. */
  .m3-list-item__supporting {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
  }

  .m3-list-item.is-selected {
    background-color: var(--c-secondary-container);
    color: var(--c-on-secondary-container);
  }

  .m3-list-item.is-selected .m3-list-item__supporting {
    color: inherit;
  }

  .m3-list--segmented > .m3-list-item {
    border-radius: var(--r-extra-small);
    background-color: var(--card);
  }

  .m3-list--in-pane > .m3-list-item {
    background-color: var(--card-in);
  }

  .m3-list--segmented > .m3-list-item:first-child {
    border-start-start-radius: var(--r-large-increased);
    border-start-end-radius: var(--r-large-increased);
  }

  .m3-list--segmented > .m3-list-item:last-child {
    border-end-start-radius: var(--r-large-increased);
    border-end-end-radius: var(--r-large-increased);
  }

  .m3-list--segmented > .is-interactive:hover {
    border-radius: var(--r-medium);
  }

  .m3-list--segmented > .m3-list-item:focus-within,
  .m3-list--segmented > .m3-list-item:active,
  .m3-list--segmented > .m3-list-item.is-selected {
    border-radius: var(--r-large);
  }

  .m3-list--segmented > .m3-list-item.is-selected {
    background-color: var(--c-secondary-container);
  }

  .m3-list-item.is-disabled {
    opacity: var(--state-disabled);
  }
}
</style>
