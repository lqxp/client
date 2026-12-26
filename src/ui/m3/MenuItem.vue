<script setup lang="ts">
/**
 * One menu entry. With `checked` set it is a menuitemcheckbox that stays
 * open when toggled; with `radio` too, a menuitemradio, one of a set, that
 * closes the menu once chosen. The menu moves the focus, so items are out of the tab
 * order.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check } from "@/ui/icons/symbols";
import type { SymbolPaths } from "@/ui/icons/symbols";
import "./m3.css";

const props = withDefaults(defineProps<{ icon?: SymbolPaths | undefined; trailingText?: string; checked?: boolean | undefined; radio?: boolean; disabled?: boolean }>(), {
  icon: undefined,
  trailingText: "",
  checked: undefined,
  radio: false,
  disabled: false,
});
const emit = defineEmits<{ select: [] }>();
</script>

<template>
  <button
    type="button"
    tabindex="-1"
    :role="props.checked === undefined ? 'menuitem' : props.radio ? 'menuitemradio' : 'menuitemcheckbox'"
    :aria-checked="props.checked"
    :disabled="props.disabled"
    :class="['m3-menu-item', 'm3-interactive', 'm3-ring-in', 'motion-state', 'motion-standard', { 'is-selected': props.checked }]"
    @click="emit('select')"
  >
    <span class="m3-state motion-state" aria-hidden="true"></span>
    <MaterialSymbol v-if="props.checked" class="m3-icon" :icon="check" />
    <MaterialSymbol v-else-if="props.icon" class="m3-icon" :icon="props.icon" />
    <span class="m3-menu-item__label"><slot /></span>
    <span v-if="props.trailingText" class="m3-menu-item__trailing">{{ props.trailingText }}</span>
  </button>
</template>

<style>
@layer primitives {
  .m3-menu-item {
    display: flex;
    align-items: center;
    gap: var(--menu-gap);
    box-sizing: border-box;
    min-block-size: var(--menu-item);
    margin: 0;
    padding-inline: var(--menu-pad);
    border: 0;
    border-radius: var(--r-extra-small);
    background: none;
    color: var(--c-on-surface);
    font-family: var(--font);
    font-size: var(--t-label-large-size);
    font-weight: var(--t-label-large-weight);
    line-height: var(--t-label-large-line-height);
    text-align: start;
    white-space: nowrap;
    --_icon: var(--menu-icon);
  }

  .m3-menu-item:first-child {
    border-start-start-radius: var(--r-medium);
    border-start-end-radius: var(--r-medium);
  }

  .m3-menu-item:last-child {
    border-end-start-radius: var(--r-medium);
    border-end-end-radius: var(--r-medium);
  }

  .m3-menu-item.is-selected {
    border-radius: var(--r-medium);
    background-color: var(--c-tertiary-container);
    color: var(--c-on-tertiary-container);
  }

  .m3-menu-item .m3-icon {
    color: var(--c-on-surface-variant);
  }

  .m3-menu-item.is-selected .m3-icon {
    color: inherit;
  }

  .m3-menu-item__label {
    flex: 1 1 auto;
  }

  .m3-menu-item__trailing {
    color: var(--c-on-surface-variant);
  }

  .m3-menu-item:disabled {
    opacity: var(--state-disabled);
  }
}
</style>
