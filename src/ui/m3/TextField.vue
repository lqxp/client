<script setup lang="ts">
/**
 * Outlined text field (the filled variant is not used) on a native input. The label floats when
 * the field has focus or a value; supporting text, the error message and the
 * character count are tied to the input with aria-describedby. Put an icon
 * button (clear, show password) in the `trailing` slot. Other attributes
 * (name, minlength, spellcheck, data-*) go to the input; `rows` makes it a
 * text area.
 */
import { computed, ref, useId } from "vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import type { SymbolPaths } from "@/ui/icons/symbols";
import "./m3.css";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    label: string;
    type?: "text" | "password" | "email" | "search" | "tel" | "url";
    icon?: SymbolPaths | undefined;
    supporting?: string;
    /** Shown instead of the supporting text, and marks the input invalid. */
    error?: string;
    maxlength?: number | undefined;
    disabled?: boolean;
    required?: boolean;
    autocomplete?: string;
    rows?: number | undefined;
    /** Shows "length/maxlength" under the field; off for passwords and logins, where the count only adds noise. */
    counter?: boolean;
  }>(),
  { type: "text", icon: undefined, maxlength: undefined, supporting: "", error: "", disabled: false, required: false, autocomplete: "off", rows: undefined, counter: true },
);
const value = defineModel<string>({ default: "" });

const id = useId();
const supportId = `${id}-support`;
const support = computed(() => props.error || props.supporting);
const counted = computed(() => props.counter && props.maxlength !== undefined);
const hasSupport = computed(() => Boolean(support.value) || counted.value);

const input = ref<HTMLInputElement | HTMLTextAreaElement | null>(null);
defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
  <div :class="['m3-field', 'm3-field--outlined', { 'is-populated': value !== '', 'is-error': Boolean(props.error), 'is-disabled': props.disabled, 'has-icon': Boolean(props.icon), 'is-multiline': props.rows !== undefined }]">
    <label class="m3-field__box motion-state" :for="id">
      <fieldset class="m3-field__outline motion-state" aria-hidden="true">
        <legend class="m3-field__legend"><span>{{ props.label }}</span></legend>
      </fieldset>
      <MaterialSymbol v-if="props.icon" class="m3-icon m3-field__icon" :icon="props.icon" />
      <span class="m3-field__body">
        <span class="m3-field__label motion-state">{{ props.label }}</span>
        <textarea
          v-if="props.rows !== undefined"
          :id="id"
          ref="input"
          v-model="value"
          v-bind="$attrs"
          class="m3-field__input"
          :rows="props.rows"
          :maxlength="props.maxlength"
          :disabled="props.disabled"
          :required="props.required"
          :autocomplete="props.autocomplete"
          :aria-invalid="props.error ? true : undefined"
          :aria-describedby="hasSupport ? supportId : undefined"
        ></textarea>
        <input
          v-else
          :id="id"
          ref="input"
          v-model="value"
          v-bind="$attrs"
          class="m3-field__input"
          :type="props.type"
          :maxlength="props.maxlength"
          :disabled="props.disabled"
          :required="props.required"
          :autocomplete="props.autocomplete"
          :aria-invalid="props.error ? true : undefined"
          :aria-describedby="hasSupport ? supportId : undefined"
        />
      </span>
      <slot name="trailing" />
    </label>
    <div v-if="hasSupport" :id="supportId" class="m3-field__support">
      <span>{{ support }}</span>
      <span v-if="counted" class="m3-field__count">{{ value.length }}/{{ props.maxlength }}</span>
    </div>
  </div>
</template>

<style>
@layer primitives {
  .m3-field {
    display: inline-flex;
    flex-direction: column;
    min-inline-size: 0;
    font-family: var(--font);
    --_icon: var(--text-field-icon);
    --_accent: var(--c-primary);
    --_label: var(--c-on-surface-variant);
    --_edge: var(--c-outline);
  }

  .m3-field.is-error {
    --_accent: var(--c-error);
    --_label: var(--c-error);
    --_edge: var(--c-error);
  }

  .m3-field__box {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--text-field-pad-icon);
    box-sizing: border-box;
    block-size: var(--text-field-height);
    padding-inline: var(--text-field-pad);
    color: var(--c-on-surface-variant);
    cursor: text;
  }

  .m3-field.has-icon .m3-field__box {
    padding-inline-start: var(--text-field-pad-icon);
  }

  .m3-field__body {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    align-self: stretch;
    min-inline-size: 0;
  }

  .m3-field__input {
    flex: 1 1 auto;
    min-inline-size: 0;
    margin: 0;
    padding: 0;
    border: 0;
    outline: none;
    background: none;
    color: var(--c-on-surface);
    font: inherit;
    font-size: var(--t-body-large-size);
    line-height: var(--t-body-large-line-height);
    caret-color: var(--_accent);
  }

  /* A text area grows downwards; its label stays on the first line. */
  .m3-field.is-multiline .m3-field__box {
    align-items: flex-start;
    block-size: auto;
    min-block-size: var(--text-field-height);
  }

  textarea.m3-field__input {
    resize: vertical;
  }

  .m3-field--outlined textarea.m3-field__input {
    padding-block: calc((var(--text-field-height) - var(--t-body-large-line-height)) / 2);
  }

  .m3-field__label {
    position: absolute;
    inset-block-start: calc((var(--text-field-height) - var(--t-body-large-line-height)) / 2);
    inset-inline-start: 0;
    max-inline-size: 100%;
    overflow: hidden;
    color: var(--_label);
    font-size: var(--t-body-large-size);
    line-height: var(--t-body-large-line-height);
    white-space: nowrap;
    text-overflow: ellipsis;
    transform-origin: left top;
    pointer-events: none;
  }

  .m3-field:focus-within {
    --_label: var(--_accent);
  }

  .m3-field--outlined:focus-within .m3-field__label,
  .m3-field--outlined.is-populated .m3-field__label {
    translate: var(--_float-x, 0) calc((var(--t-body-large-line-height) - var(--text-field-height)) / 2 - var(--t-body-large-line-height) * var(--text-field-label-scale) / 2);
    scale: var(--text-field-label-scale);
  }

  /* An outlined field's floating label sits on the border at the field's start, past the icon. */
  .m3-field--outlined.has-icon {
    --_float-x: calc(var(--text-field-pad) - var(--text-field-pad-icon) * 2 - var(--text-field-icon));
  }

  .m3-field__outline {
    position: absolute;
    inset: calc(-1 * var(--s-4)) 0 0;
    margin: 0;
    padding: 0 calc(var(--text-field-pad) - var(--s-4));
    border: var(--text-field-indicator) solid var(--_edge);
    border-radius: var(--r-extra-small);
    pointer-events: none;
  }

  .m3-field__box:hover .m3-field__outline {
    border-color: var(--c-on-surface);
  }

  .m3-field--outlined:focus-within .m3-field__outline {
    border-width: var(--text-field-indicator-focus);
    border-color: var(--_accent);
  }

  /* The notch the floating label sits in: empty until the label floats. */
  .m3-field__legend {
    max-inline-size: 0;
    overflow: hidden;
    block-size: var(--t-body-small-line-height);
    padding: 0;
    visibility: hidden;
    font-size: var(--t-body-small-size);
    white-space: nowrap;
  }

  .m3-field__legend > span {
    padding-inline: var(--s-4);
  }

  .m3-field--outlined:focus-within .m3-field__legend,
  .m3-field--outlined.is-populated .m3-field__legend {
    max-inline-size: 100%;
  }

  .m3-field__support {
    display: flex;
    justify-content: space-between;
    gap: var(--s-16);
    padding: var(--text-field-support) var(--text-field-pad) 0;
    color: var(--c-on-surface-variant);
    font-size: var(--t-body-small-size);
    line-height: var(--t-body-small-line-height);
  }

  .m3-field.is-error .m3-field__support {
    color: var(--c-error);
  }

  .m3-field__count {
    margin-inline-start: auto;
  }

  .m3-field.is-disabled {
    opacity: var(--state-disabled);
  }

  .m3-field.is-disabled .m3-field__box {
    cursor: default;
  }
}
</style>
