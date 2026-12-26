<script setup lang="ts">
/**
 * The computer's side: new chat, the places, then at the foot my picture and
 * the settings. In a low window the names go (they stay as tooltips and for
 * screen readers) and the places draw together; lower still, they scroll.
 */
import { computed } from "vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { editSquare as writeNew } from "@/ui/icons/symbols";
import type { NavItem } from "@/ui/m3/types";
import { numberFormat } from "@/utils/intl";
import { useI18n } from "@/composables/useI18n";
import MyPicture from "./MyPicture.vue";
import type { FrameText, Me } from "./appFrame";

const props = withDefaults(defineProps<{ items: readonly NavItem[]; text: FrameText; me?: Me | null }>(), { me: null });
const open = defineModel<string>({ required: true });
const emit = defineEmits<{ newChat: []; me: []; again: [] }>();
const { locale } = useI18n();
const groups = computed(() => [props.items.filter((item) => !item.end), props.items.filter((item) => item.end)]);
const count = (n: number): string => (n > 99 ? `${numberFormat(locale.value).format(99)}+` : numberFormat(locale.value).format(n));
function choose(id: string): void {
  if (id === open.value) emit("again");
  else open.value = id;
}
</script>

<template>
  <nav class="place-rail" :aria-label="props.text.nav">
    <button type="button" class="place-rail__new m3-interactive m3-ring motion-state motion-press" :aria-label="props.text.newChat" :title="props.text.newChat" aria-haspopup="menu" @click="emit('newChat')">
      <span class="m3-state motion-state" aria-hidden="true"></span>
      <MaterialSymbol class="m3-icon" :icon="writeNew" />
    </button>
    <div v-for="(group, end) in groups" :key="end" :class="end ? 'place-rail__end' : 'place-rail__places'">
      <MyPicture v-if="end && props.me" class="place-rail__me" :me="props.me" @click="emit('me')" />
      <button v-for="item in group" :key="item.id" type="button" :data-place="item.id" :class="['place-rail__item', 'm3-interactive', { 'is-open': item.id === open }]" :style="{ '--_letters': item.label.length }" :title="item.label" :aria-current="item.id === open ? 'page' : undefined" @click="choose(item.id)">
        <span class="place-rail__pill m3-ring motion-state">
          <span class="m3-state motion-state" aria-hidden="true"></span>
          <MaterialSymbol class="m3-icon" :icon="item.icon" :filled="item.id === open" />
          <span v-if="typeof item.badge === 'number'" class="place-rail__count">{{ count(item.badge) }}</span>
        </span>
        <span class="place-rail__label">{{ item.label }}</span>
      </button>
    </div>
  </nav>
</template>

<style>
@layer components {
  .place-rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    box-sizing: border-box;
    inline-size: calc(88 * var(--u));
    block-size: 100%;
    padding-block: calc(20 * var(--u)) calc(10 * var(--u));
    color: var(--c-on-surface-variant);
    font-family: var(--font);
  }

  .place-rail button {
    border: 0;
  }

  .place-rail__new {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 56px;
    block-size: 56px;
    border-radius: calc(18 * var(--u));
    background-color: var(--sheet-ink);
    color: var(--sheet-on-ink);
    --_icon: 26px;
  }

  .place-rail__places,
  .place-rail__end {
    display: flex;
    flex-direction: column;
    align-items: center;
    inline-size: 100%;
  }

  .place-rail__places {
    flex: 1 1 auto;
    min-block-size: 0;
    margin-block-start: calc(28 * var(--u));
    overflow: hidden auto;
    scrollbar-width: none;
  }

  .place-rail__end {
    flex: none;
  }

  .place-rail__me {
    --_size: 48px;
    --_mark: 18px;
    --_ground: var(--c-surface-container);

    inline-size: 72px;
    block-size: 72px;
    margin-block-end: calc(12 * var(--u));
  }

  .place-rail__item {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    inline-size: 100%;
    min-block-size: 68px;
    padding: calc(8 * var(--u)) 0;
    background: none;
    color: inherit;
    container-type: inline-size;
    --_icon: 24px;
  }

  .place-rail__pill {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 56px;
    block-size: 32px;
    border-radius: var(--r-large);
  }

  .is-open .place-rail__pill {
    background-color: var(--c-secondary-container);
    color: var(--c-on-surface);
  }

  .place-rail__count {
    position: absolute;
    inset-block-start: 1px;
    inset-inline-start: calc(50% + 13px);
    font-size: min(16px, calc(12 * var(--t)));
    font-weight: var(--sheet-bold);
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }

  .place-rail__label {
    max-inline-size: 100%;
    margin-block-start: calc(5 * var(--u));
    font-size: min(calc(12 * var(--t)), calc((100cqi - 8px) / (var(--_letters) * 0.52)));
    font-weight: var(--place-label);
    line-height: var(--sheet-line-tight);
    white-space: nowrap;
  }

  .is-open .place-rail__label {
    color: var(--c-on-surface);
    font-weight: var(--place-label-open);
  }

  @media (height < 560px) {
    .place-rail__places {
      margin-block-start: calc(12 * var(--u));
    }

    .place-rail__item {
      min-block-size: var(--target-min);
    }

    .place-rail__label {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    .place-rail__me {
      block-size: 60px;
      margin-block-end: 0;
    }
  }
}
</style>
