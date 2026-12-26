<script setup lang="ts">
/**
 * My round picture, and in a bite of the ground at 45 degrees the mark of my
 * status: a shape as well as a colour. The mark is an image of the name the
 * button already says.
 */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { visibilityOff } from "@/ui/icons/symbols";
import Avatar from "@/ui/Avatar.vue";
import type { Me } from "./appFrame";
import "@/ui/m3/m3.css";

const props = defineProps<{ me: Me }>();
const emit = defineEmits<{ click: [] }>();
const { t } = useI18n();
const label = computed(() => t("shell.me", { status: t(`shell.status.${props.me.status}`) }));
</script>

<template>
  <button type="button" class="my-picture m3-interactive" :aria-label="label" :title="label" @click="emit('click')">
    <span class="my-picture__box m3-ring motion-state motion-press">
      <Avatar :name="props.me.name || '?'" :src="props.me.src" :accent="props.me.accent" size="sm" />
      <span class="my-picture__bite" :data-status="props.me.status">
        <MaterialSymbol v-if="props.me.status === 'invisible'" class="m3-icon" :icon="visibilityOff" />
        <svg v-else viewBox="0 0 12 12" fill="currentColor" aria-hidden="true" focusable="false">
          <circle v-if="props.me.status === 'online'" cx="6" cy="6" r="5.4" />
          <path v-else-if="props.me.status === 'doNotDisturb'" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" d="M2.4 2.4l7.2 7.2M9.6 2.4L2.4 9.6" />
          <template v-else><path d="M6 .8a5.2 5.2 0 0 0 0 10.4z" /><circle cx="6" cy="6" r="4.4" fill="none" stroke="currentColor" stroke-width="1.7" /></template>
        </svg>
      </span>
    </span>
  </button>
</template>

<style>
@layer components {
  .my-picture {
    --_size: 40px;
    --_mark: 16px;
    --_bite: 3.5px;

    display: grid;
    flex: none;
    place-items: center;
    min-inline-size: var(--target-min);
    min-block-size: var(--target-min);
    padding: 0;
    border: 0;
    background: none;
  }

  .my-picture__box {
    position: relative;
    display: block;
    border-radius: 50%;
  }

  .my-picture .avatar {
    --_size: inherit;
    --_type: calc(var(--_size) * 0.36);

    vertical-align: top;
  }

  /* Its centre lies at .74 of the radius, both ways. */
  .my-picture__bite {
    position: absolute;
    inset-block-start: calc(var(--_size) * 0.87 - var(--_mark) / 2 - var(--_bite));
    inset-inline-start: calc(var(--_size) * 0.87 - var(--_mark) / 2 - var(--_bite));
    box-sizing: content-box;
    inline-size: var(--_mark);
    block-size: var(--_mark);
    padding: var(--_bite);
    border-radius: 50%;
    background-color: var(--_ground, var(--c-surface));
    color: var(--status-free);
    --_icon: var(--_mark);
  }

  .my-picture__bite svg {
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }

  .my-picture__bite[data-status="idle"] { color: var(--status-soon); }
  .my-picture__bite[data-status="doNotDisturb"] { color: var(--status-quiet); }
  .my-picture__bite[data-status="invisible"] { color: var(--c-on-surface); }
}
</style>
