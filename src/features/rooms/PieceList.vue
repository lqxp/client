<script setup lang="ts" generic="T extends string | number">
/**
 * One of several, each on its own joined piece, under one another or
 * `across`; the chosen one is lighter and, in a list, has a check. Plain
 * buttons and not radios: a choice here goes to everybody at once, so the
 * arrow keys must not make one on the way to another.
 */
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check } from "@/ui/icons/symbols";

const props = defineProps<{ options: readonly { value: T; label: string }[]; label: string; /** `null`: none of them says how it is. */ chosen: T | null; busy?: boolean; across?: boolean }>();
const emit = defineEmits<{ choose: [value: T] }>();
</script>

<template>
  <div class="pieces" :class="{ 'is-across': props.across }" role="group" :aria-label="props.label">
    <button
      v-for="o in props.options"
      :key="o.value"
      type="button"
      class="pieces__one m3-interactive m3-ring-in"
      :class="{ 'is-chosen': o.value === props.chosen }"
      :aria-pressed="o.value === props.chosen"
      :aria-disabled="props.busy || undefined"
      :data-value="o.value"
      @click="!props.busy && emit('choose', o.value)"
    >
      <span class="m3-state motion-state" aria-hidden="true"></span>
      <span>{{ o.label }}</span>
      <MaterialSymbol v-if="!props.across && o.value === props.chosen" class="m3-icon" :icon="check" />
    </button>
  </div>
</template>
