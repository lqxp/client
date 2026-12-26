<script setup lang="ts" generic="T extends string | number">
/**
 * A choice inside a compact control: a button that shows the current value
 * and opens an expressive menu of menuitemradio entries, the chosen one
 * checked. For lists too long for a ChoiceGroup (timers, languages). The
 * button's name holds the visible value too (WCAG 2.5.3).
 */
import { computed, ref } from "vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { keyboardArrowDown } from "@/ui/icons/symbols";
import Button from "./Button.vue";
import Menu from "./Menu.vue";
import MenuItem from "./MenuItem.vue";
import type { ChoiceOption } from "./types";

const props = defineProps<{ options: readonly ChoiceOption<T>[]; label: string; disabled?: boolean }>();
const model = defineModel<T>({ required: true });
const open = ref(false);
const current = computed(() => props.options.find((o) => o.value === model.value)?.label ?? "");
</script>

<template>
  <div class="m3-menu-select">
    <Button
      variant="outlined"
      :disabled="props.disabled"
      :aria-label="current ? `${props.label}, ${current}` : props.label"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="open = !open"
    >
      {{ current }}<MaterialSymbol class="m3-icon" :icon="keyboardArrowDown" />
    </Button>
    <Menu v-model:open="open" :label="props.label">
      <MenuItem
        v-for="option in props.options"
        :key="option.value"
        radio
        :checked="option.value === model"
        :icon="option.icon"
        :disabled="option.disabled ?? false"
        @select="model = option.value"
      >
        {{ option.label }}
      </MenuItem>
    </Menu>
  </div>
</template>

<style>
@layer primitives {
  .m3-menu-select {
    position: relative;
    display: inline-flex;
  }

  .m3-menu-select .m3-button__label {
    display: inline-flex;
    align-items: center;
    gap: var(--s-4);
  }

  /* Opens from the end edge: the control usually ends a settings row. */
  .m3-menu-select .m3-menu {
    inset-inline: auto 0;
    transform-origin: top right;
  }
}
</style>
