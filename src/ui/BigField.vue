<script setup lang="ts">
/**
 * The large field of the arrival and unlock pages: the label sits inside,
 * above what is typed, `count` beside it and `hint` below; the slot takes the place of the hint. `tone` colours the edge; the
 * words that go with it are on the page, tied by `describedby`. A password
 * gets a button that shows it. Those of a .field-pair join up.
 */
import { computed, ref, useAttrs, useTemplateRef } from "vue";
import { useI18n } from "@/composables/useI18n";
import IconButton from "@/ui/m3/IconButton.vue";
import { visibility, visibilityOff } from "@/ui/icons/symbols";

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<{ label: string; hideLabel?: boolean; hint?: string; count?: string; prefix?: string; type?: "text" | "password"; area?: boolean; tone?: "" | "ok" | "no"; describedby?: string }>(), {
  hideLabel: false,
  hint: "",
  count: "",
  prefix: "",
  type: "text",
  area: false,
  tone: "",
  describedby: "",
});
const value = defineModel<string>({ default: "" });
const { t } = useI18n();
/** A class is for the whole field, the rest for its input. */
const attrs = useAttrs();
const rest = computed(() => ({ ...attrs, class: undefined }));
const shown = ref(false);
const input = useTemplateRef<HTMLInputElement | HTMLTextAreaElement>("input");
const type = computed(() => (props.type === "password" && !shown.value ? "password" : "text"));
defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
  <div :class="['big-field', $attrs['class'], { 'big-field--area': props.area, 'is-ok': props.tone === 'ok', 'is-error': props.tone === 'no' }]">
    <label class="big-field__box">
      <span :class="props.hideLabel ? 'm3-visually-hidden' : 'big-field__label'">{{ props.label }}<span v-if="props.count" id="arrival-count" class="big-field__count">{{ props.count }}</span></span>
      <span class="big-field__line">
        <span v-if="props.prefix" class="big-field__prefix" aria-hidden="true">{{ props.prefix }}</span>
        <textarea v-if="props.area" ref="input" v-model="value" v-bind="rest" class="big-field__input" autocapitalize="off" spellcheck="false" :aria-invalid="props.tone === 'no' || undefined" :aria-describedby="props.describedby || undefined"></textarea>
        <input v-else ref="input" v-model="value" v-bind="rest" class="big-field__input" :type="type" autocapitalize="off" spellcheck="false" :aria-invalid="props.tone === 'no' || undefined" :aria-describedby="props.describedby || undefined" />
      </span>
    </label>
    <span v-if="props.hint" class="big-field__hint">{{ props.hint }}</span>
    <slot />
    <IconButton v-if="props.type === 'password'" class="big-field__eye" :icon="shown ? visibilityOff : visibility" :label="t(shown ? 'shell.arrival.hide' : 'shell.arrival.show')" @click="shown = !shown" />
  </div>
</template>

<style>
@layer primitives {
  .big-field {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    min-block-size: var(--arrival-field);
    border-radius: var(--_top, var(--s-24)) var(--_top, var(--s-24)) var(--_end, var(--s-24)) var(--_end, var(--s-24));
    background-color: var(--c-surface-container-high);
    color: var(--c-on-surface);
  }

  .big-field__box {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    justify-content: center;
    align-self: stretch;
    min-inline-size: 0;
    padding: var(--s-12) var(--s-20);
    cursor: text;
  }

  .big-field__label,
  .big-field__hint {
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
  }

  .big-field__count {
    float: inline-end;
  }

  /* A few words about the field, under what is typed. */
  .big-field__hint {
    flex: 1 0 100%;
    margin-block-start: calc(-1 * var(--s-8));
    padding: 0 var(--s-20) var(--s-12);
  }

  .big-field__line {
    display: flex;
    align-items: baseline;
  }

  .big-field__input,
  .big-field__prefix {
    font-size: var(--t-headline-small-size);
    font-weight: var(--t-title-large-weight);
    line-height: var(--t-headline-small-line-height);
  }

  .big-field__prefix {
    color: var(--c-on-surface-variant);
  }

  .big-field__input {
    flex: 1 1 0;
    min-inline-size: 0;
    padding: 0;
    caret-color: var(--c-primary);
  }

  /* A 48 px touch target that takes no more room than its line of text. */
  input.big-field__input {
    box-sizing: border-box;
    /* 1lh is not a whole pixel: without the floor the box can fall a fraction short. */
    min-block-size: 48px;
    padding-block: max(0px, (48px - 1lh) / 2);
    margin-block: min(0px, (1lh - 48px) / 2);
  }

  .big-field__eye {
    margin-inline-end: var(--s-12);
  }

  .big-field:focus-within {
    outline: var(--focus-width) solid var(--c-primary);
    outline-offset: calc(-1 * var(--focus-width));
  }

  .big-field.is-ok {
    outline: var(--focus-width) solid var(--c-success);
    outline-offset: calc(-1 * var(--focus-width));
  }

  .big-field.is-error {
    outline: var(--focus-width) solid var(--c-error);
    outline-offset: calc(-1 * var(--focus-width));
  }

  .big-field--area .big-field__line {
    flex: 1 1 auto;
    align-items: stretch;
  }

  .big-field--area .big-field__box {
    min-block-size: max(11em, min(var(--arrival-area), calc(var(--app-viewport-height, 100dvh) * 0.4)));
  }

  .big-field--area .big-field__input {
    resize: none;
    font-size: var(--t-title-medium-size);
    line-height: var(--t-title-medium-line-height);
  }

  .field-pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s-4);
  }

  .field-pair > .big-field:not(:last-child) {
    --_end: var(--r-small);
  }

  .field-pair > .big-field:not(:first-child) {
    --_top: var(--r-small);
  }

  @media (min-width: 840px) {
    .big-field {
      --_wide: var(--r-extra-large-increased);

      min-block-size: var(--arrival-field-wide);
      border-radius: var(--_top, var(--_wide)) var(--_top, var(--_wide)) var(--_end, var(--_wide)) var(--_end, var(--_wide));
    }

    .big-field__box {
      padding-inline: var(--s-32);
    }

    .big-field__hint {
      padding-inline: var(--s-32);
    }

    .big-field__input,
    .big-field__prefix {
      font-size: var(--t-display-small-size);
      line-height: var(--t-display-small-line-height);
    }

    .big-field__eye {
      margin-inline-end: var(--s-24);
    }

    .big-field--area .big-field__box {
      min-block-size: max(11em, min(var(--arrival-area-wide), calc(var(--app-viewport-height, 100dvh) * 0.4)));
    }

    .big-field--area .big-field__input {
      font-size: var(--t-headline-small-size);
      line-height: var(--t-headline-small-line-height);
    }
  }
}
</style>
