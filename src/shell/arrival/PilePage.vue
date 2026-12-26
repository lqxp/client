<script setup lang="ts">
/**
 * One page of sign-up or login ("the pile"): a coloured sheet that
 * fills the window. The answered sheets stay above it, or at its left from
 * 900 x 560; the other ways out wait below it, or at its right. An error
 * turns the sheet red and takes the place of the title. Keyboard order:
 * fields, main button, other ways, arrow; Enter is the main button, Escape
 * the arrow. Opening a page moves the focus to its first field, else to its
 * title.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, useTemplateRef } from "vue";
import { useI18n } from "@/composables/useI18n";
import CubeSpot from "@/ui/CubeSpot.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { arrowBack, check, error as errorMark } from "@/ui/icons/symbols";
import { comeFrom, fitPage } from "./pile";
import "@/ui/motion/pile.css";
import "@/styles/sheets.css";

type Ground = "blue" | "green" | "slate" | "gold" | "olive";
const props = withDefaults(
  defineProps<{
    title: string;
    titleId?: string;
    ground: Ground;
    kind?: "plain" | "short" | "words" | "photo" | "welcome";
    /** The first sheet of the pile, with the arrow and the logo; none: the page has no way back. */
    above?: Ground | "";
    /** The answered sheets: who, then as many dots as the password has characters. */
    name?: string;
    login?: string;
    dots?: number;
    error?: string;
    /** Red without words of its own: the page says why elsewhere. */
    refused?: boolean;
    status?: string;
    ok?: boolean;
    focus?: "field" | "title" | "none";
  }>(),
  { titleId: "arrival-title", kind: "plain", above: "", name: "", login: "", dots: 0, error: "", refused: false, status: "", ok: false, focus: "title" }
);
const emit = defineEmits<{ back: []; submit: [] }>();
const { t } = useI18n();
const root = useTemplateRef<HTMLElement>("root");
const red = computed(() => props.refused || props.error !== "");

const fit = (): void => {
  if (root.value) fitPage(root.value);
};
/** With a keyboard on a short window: the main button in view, and above all the field in use. */
function reveal(): void {
  const page = root.value;
  const field = document.activeElement;
  if (!page || page.scrollHeight <= page.clientHeight || !field?.matches(".pile input, .pile textarea")) return;
  page.querySelector(".pile__main")?.scrollIntoView({ block: "nearest" });
  field.scrollIntoView({ block: "nearest" });
}
const later = (): void => void nextTick(fit);
let sized: ResizeObserver | undefined;

onMounted(() => {
  const page = root.value;
  if (!page) return;
  comeFrom(page);
  fit();
  void document.fonts.ready.then(fit);
  sized = new ResizeObserver(() => {
    fit();
    reveal();
  });
  sized.observe(page);
  if (props.focus === "none") return;
  const field = props.focus === "field" ? page.querySelector<HTMLElement>(".pile__sheet input, .pile__sheet textarea") : null;
  (field ?? page.querySelector<HTMLElement>("h1"))?.focus({ preventScroll: true });
});
onUpdated(fit);
onBeforeUnmount(() => sized?.disconnect());

/** A link or 24 words have no line of their own to begin: Enter goes on, as in the other fields. */
function enter(event: KeyboardEvent): void {
  if (event.isComposing || !(event.target instanceof HTMLTextAreaElement)) return;
  event.preventDefault();
  emit("submit");
}
const escape = (event: KeyboardEvent): void => {
  if (props.above && !event.isComposing) emit("back");
};
</script>

<template>
  <main ref="root" :class="['pile', `pile--${props.kind}`, { 'is-refused': red, 'is-bare': !props.above }]" :aria-labelledby="props.titleId">
    <form class="pile__body" novalidate @submit.prevent="emit('submit')" @input="later" @click="later" @focusin="reveal" @keydown.enter="enter" @keydown.esc="escape">
      <div v-if="props.name" class="pile__spine" data-sheet="green"><b>{{ props.name }}</b><span class="pile__spine-login">{{ props.login }}</span></div>
      <div v-if="props.dots" class="pile__spine pile__spine--dots" data-sheet="slate" aria-hidden="true"><i v-for="n in Math.min(props.dots, 20)" :key="n"></i></div>
      <div v-if="$slots['picture']" class="pile__picture" data-sheet="green"><slot name="picture" /></div>
      <section class="pile__sheet" :data-sheet="red ? 'red' : props.ground">
        <CubeSpot v-if="props.kind === 'welcome'" kind="rest" class="pile__mark" />
        <h1 :id="props.titleId" class="pile__title" tabindex="-1">
          <MaterialSymbol v-if="props.error" class="m3-icon" :icon="errorMark" />
          <span class="pile__title-text" :role="props.error ? 'alert' : undefined">{{ props.error || props.title }}</span>
        </h1>
        <div v-if="$slots['default']" class="pile__in"><slot /></div>
        <slot name="status">
          <!-- Always there: a live region must exist before its words. -->
          <p id="arrival-status" :class="['pile__status', { 'is-ok': props.ok }]" role="status"><MaterialSymbol v-if="props.ok && props.status" class="m3-icon" :icon="check" /><span>{{ props.status }}</span></p>
        </slot>
        <div v-if="$slots['main']" class="pile__foot"><slot name="main" /></div>
      </section>
      <slot name="ways" />
      <div v-if="props.kind !== 'welcome'" class="pile__rail" :data-sheet="props.above || undefined">
        <CubeSpot kind="rest" class="pile__logo" />
        <button v-if="props.above" type="button" class="pile__back" :aria-label="t('shell.back')" @click="emit('back')"><MaterialSymbol class="m3-icon" :icon="arrowBack" /></button>
      </div>
    </form>
  </main>
</template>

<style>
@layer components {
  .pile {
    --_view: var(--app-viewport-height, 100dvh);
    --_over: calc(24 * var(--u));
    --_side: calc(22 * var(--u));

    position: relative;
    min-block-size: 0;
    overflow: hidden auto;
    font-family: var(--font);
  }

  /* Pages that follow each other share one cell, and stay under the cube. */
  .arrival-stack {
    display: grid;
    flex: 1 1 auto;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    min-block-size: 0;
    overflow: clip;
    isolation: isolate;
  }

  .arrival-stack > * {
    grid-area: 1 / 1;
  }

  .pile__body {
    display: flex;
    flex-direction: column;
    min-block-size: 100%;
  }

  /* Each sheet lies on the one before: that one goes on under its corners. */
  .pile__sheet,
  .pile__spine,
  .pile__picture,
  .pile__way {
    box-sizing: border-box;
    min-inline-size: 0;
    border: 0 solid var(--_edge);
    border-start-start-radius: var(--_over);
    border-start-end-radius: var(--_over);
  }

  .pile__spine ~ .pile__sheet,
  .pile__spine,
  .pile__way {
    border-block-start-width: 1.5px;
  }

  .pile__rail {
    display: flex;
    flex: none;
    flex-direction: row-reverse;
    align-items: flex-end;
    justify-content: space-between;
    box-sizing: border-box;
    order: -2;
    block-size: calc(max(92px, var(--app-safe-top) + 58px) + var(--_over));
    padding: 0 calc(17 * var(--u)) calc(var(--_over) + 2 * var(--u)) var(--s-4);
  }

  .pile__logo {
    inline-size: calc(42 * var(--u));
    block-size: calc(42 * var(--u));
    margin-block-end: calc(9 * var(--u));
  }

  .pile__back {
    display: grid;
    place-items: center;
    inline-size: var(--target-min);
    block-size: var(--target-min);
    cursor: pointer;
    --_icon: calc(24 * var(--u));
  }

  .pile__spine {
    display: flex;
    z-index: 1;
    flex: none;
    flex-wrap: wrap;
    justify-content: space-between;
    order: -1;
    block-size: calc(24 * var(--u) + 28 * var(--t) + var(--_over));
    margin-block-start: calc(-1 * var(--_over));
    padding-inline: var(--_side);
    overflow: hidden;
    line-height: calc(24 * var(--u) + 28 * var(--t));
    white-space: nowrap;
  }

  .pile__spine b {
    max-inline-size: 100%;
    overflow: hidden;
    font-size: calc(19 * var(--t));
    font-weight: var(--sheet-bold);
    text-overflow: ellipsis;
  }

  /* On a second line, out of sight, when both do not fit. */
  .pile__spine-login {
    max-inline-size: 100%;
    overflow: hidden;
    color: var(--_quiet);
    font-size: calc(15 * var(--t));
    font-weight: var(--sheet-plain);
    text-overflow: ellipsis;
  }

  .pile__spine--dots {
    gap: calc(4.6 * var(--u));
    flex-wrap: nowrap;
    align-items: center;
    justify-content: flex-start;
    padding-block-end: var(--_over);
  }

  .pile__spine--dots i {
    flex: none;
    inline-size: calc(8.4 * var(--u));
    block-size: calc(8.4 * var(--u));
    border-radius: 50%;
    background-color: var(--sheet-ink);
  }

  .pile__sheet {
    display: flex;
    z-index: calc(var(--sheet-z) + 1);
    flex: 1 0 auto;
    flex-direction: column;
    margin-block-start: calc(-1 * var(--_over));
  }

  .pile__sheet:has(~ .pile__way) {
    padding-block-end: var(--_over);
  }

  .pile__title {
    --_size: calc(38 * var(--t));

    display: flex;
    box-sizing: border-box;
    flex: none;
    align-items: center;
    gap: calc(10 * var(--u));
    min-block-size: calc(86 * var(--u));
    margin: 0;
    padding: calc(12 * var(--u)) var(--_side);
    outline: none;
    --_icon: calc(28 * var(--t));
  }

  .pile__title-text {
    --fit-min: 0.737;

    flex: 1 1 0;
    min-inline-size: 0;
    font-size: calc(var(--_size) * var(--fit, 1));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
    text-wrap: balance;
  }

  .is-refused .pile__title {
    color: var(--sheet-alarm);
  }

  .is-refused .pile__title:has(.m3-icon) {
    align-items: flex-start;
  }

  .is-refused .pile__title .m3-icon {
    flex: none;
    margin-block-start: calc(6 * var(--t));
  }

  .pile__in {
    display: grid;
    flex: none;
    grid-template-columns: minmax(0, 1fr);
    gap: calc(3 * var(--u));
  }

  .pile__in p {
    margin: 0;
    padding: var(--s-4) var(--_side) var(--s-16);
    font-size: calc(18 * var(--t));
    font-weight: var(--sheet-firm);
    line-height: var(--sheet-line);
  }

  .pile__status {
    display: flex;
    flex: none;
    align-items: flex-start;
    gap: calc(6 * var(--u));
    margin: 0;
    padding: calc(14 * var(--u)) var(--_side) 0;
    color: var(--_quiet);
    font-size: calc(15.5 * var(--t));
    font-weight: var(--sheet-plain);
    line-height: var(--sheet-line);
    --_icon: calc(22 * var(--t));
  }

  .pile__status .m3-icon {
    flex: none;
  }

  .pile__status.is-ok,
  .pile__status.is-strong {
    color: inherit;
  }

  .pile__status.is-strong {
    font-size: calc(18 * var(--t));
    font-weight: var(--sheet-firm);
    text-wrap: balance;
  }

  .pile__status:has(> span:empty) {
    padding: 0;
  }

  /* The main button keeps some air, less when the room is short. */
  .pile__foot {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
    align-items: center;
    padding-inline: calc(20 * var(--u));
  }

  .pile__foot::before {
    flex: 0.62 0 calc(12 * var(--u));
    max-block-size: calc(47 * var(--u));
    content: "";
  }

  .pile__foot::after {
    flex: 0.38 0 calc(12 * var(--u));
    content: "";
  }

  .pile__main {
    flex: none;
    box-sizing: border-box;
    inline-size: 100%;
    max-inline-size: 640px;
    min-block-size: calc(60 * var(--u));
    padding: calc(13 * var(--u)) calc(18 * var(--u));
    border-radius: calc(52 * var(--u));
    background-color: var(--sheet-ink);
    color: var(--_f);
    font-size: calc(17 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
    overflow-wrap: anywhere;
    cursor: pointer;
  }

  /* Looks off, still answers: pressing it says what is missing. */
  .pile__main[aria-disabled="true"] {
    background-color: var(--_strong);
    color: var(--_quiet);
  }

  .pile__link {
    min-block-size: var(--target-min);
    margin-block: var(--s-4);
    padding-inline: var(--s-24);
    font-size: calc(18 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
    cursor: pointer;
  }

  .pile__way {
    display: flex;
    z-index: calc(var(--sheet-z) + 2);
    flex: none;
    align-items: flex-start;
    gap: calc(12 * var(--u));
    inline-size: 100%;
    min-block-size: calc(60 * var(--u) + var(--_over));
    margin-block-start: calc(-1 * var(--_over));
    padding: calc(17 * var(--u)) var(--_side) calc(17 * var(--u) + var(--_over));
    font-size: calc(18 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
    text-align: start;
    cursor: pointer;
    --_icon: calc(26 * var(--u));
  }

  .pile__way .m3-icon {
    flex: none;
    margin-block-start: calc(-2 * var(--u));
  }

  .pile__way[data-sheet="ink"] {
    border-width: 0;
    color: var(--sheet-on-ink);
  }

  .pile__way:last-of-type {
    min-block-size: calc(92 * var(--u) + var(--app-safe-bottom));
  }

  .is-keyboard-open .pile__way:last-of-type {
    min-block-size: calc(66 * var(--u));
    padding-block-end: calc(17 * var(--u));
  }

  .pile__way-text {
    flex: 1 1 0;
    min-inline-size: 0;
    font-size: calc(1em * var(--fit, 1));
  }

  .pile__main:focus-visible,
  .pile__link:focus-visible {
    outline: 4px solid var(--sheet-ink);
    outline-offset: 3px;
  }

  .pile__back:focus-visible,
  .pile .big-field__eye:focus-visible {
    outline: 4px solid var(--sheet-ink);
    outline-offset: -4px;
  }

  .pile__way:focus-visible {
    outline: 4px solid currentcolor;
    outline-offset: -14px;
  }

  /* Without a sheet above: the title stands at the top, the logo at its right. */
  .is-bare .pile__sheet {
    margin: 0;
    padding-block-start: max(38px, var(--app-safe-top));
    border-radius: 0;
  }

  .is-bare .pile__title {
    --_size: calc(40 * var(--t));

    padding-inline-end: calc(72 * var(--u));
  }

  .is-bare .pile__rail {
    position: absolute;
    z-index: calc(var(--sheet-z) + 3);
    inset: calc(max(38px, var(--app-safe-top)) + 22 * var(--u)) calc(17 * var(--u)) auto auto;
    block-size: auto;
    padding: 0;
    pointer-events: none;
  }

  .is-bare .pile__logo {
    margin: 0;
  }

  /* Fields as wide as the sheet, without a box: the words themselves are large. */
  .pile .big-field {
    --_type: 32;

    align-items: stretch;
    min-block-size: calc(100 * var(--u));
    border-radius: 0;
    outline: none;
    background-color: var(--_soft);
    color: inherit;
  }

  :where(:root[data-keys]) .pile .big-field:focus-within {
    outline: var(--focus-width) solid var(--sheet-ink);
    outline-offset: calc(-1 * var(--focus-width));
  }

  .pile .big-field:has(.big-field__hint) {
    min-block-size: calc(132 * var(--u));
  }

  .pile .big-field:focus-within,
  .pile .big-field.is-error {
    background-color: var(--_strong);
  }

  .pile .big-field__box {
    justify-content: flex-start;
    padding: calc(14 * var(--u)) var(--_side) calc(8 * var(--u));
  }

  .pile .big-field__label,
  .pile .big-field__hint,
  .pile .big-field__count {
    color: var(--_quiet);
    font-size: calc(15 * var(--t));
    font-weight: var(--sheet-firm);
    line-height: var(--sheet-line);
  }

  .pile .big-field__hint {
    align-self: flex-end;
    margin: 0;
    padding: 0 var(--_side) calc(12 * var(--u));
    font-size: calc(14.5 * var(--t));
    font-weight: var(--sheet-plain);
    line-height: var(--sheet-line);
  }

  .pile .big-field__count {
    color: inherit;
    font-weight: var(--sheet-bold);
  }

  .pile .big-field__line {
    flex: 1 1 auto;
    align-items: center;
  }

  .pile .big-field__input,
  .pile .big-field__prefix {
    font-size: calc(var(--_type) * var(--k, 1) * var(--t) * var(--fit, 1));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line);
    caret-color: currentcolor;
  }

  .pile .big-field__input::selection {
    background-color: var(--sheet-ink);
    color: var(--_f);
  }

  .pile .big-field__prefix {
    color: var(--_quiet);
  }

  .pile .big-field__input[type="password"] {
    --_type: 28;
  }

  .pile .big-field__eye {
    --_fg: currentcolor;

    align-self: center;
    margin-inline-end: calc(9 * var(--u));
    color: inherit;
  }

  .pile .big-field--area .big-field__box {
    min-block-size: calc(164 * var(--u));
  }

  .pile .big-field--area .big-field__line {
    align-items: stretch;
  }

  .pile .big-field--area .big-field__input {
    --_type: 21;

    field-sizing: content;
    font-weight: var(--sheet-firm);
    overflow-wrap: anywhere;
  }

  .pile--short .big-field {
    --_type: 26;

    min-block-size: calc(84 * var(--u));
  }

  .pile--short .big-field--area .big-field__box {
    min-block-size: calc(206 * var(--u));
  }

  .pile--short .big-field--area .big-field__input {
    --_type: 20;

    overflow-wrap: normal;
  }

  .pile--short .is-long .big-field__input {
    --_type: 17;
  }

  .pile .big-field--name {
    --_type: 82;

    min-block-size: calc(190 * var(--u));
  }

  .pile .big-field--name .big-field__box {
    padding-block-end: 0;
  }

  .pile .big-field--name .big-field__prefix {
    --_type: 82;
  }

  .pile .big-field--name .big-field__line {
    /* 82 only fits a phone's width; the text size of the person lifts it a little. */
    --t: min(0.0625rem, 1.25px);
  }

  /* 24 words. */
  .word-grid {
    container-type: inline-size;
  }

  .word-grid__columns {
    display: block;
    margin: 0;
    padding: 0;
    list-style: none;
    columns: 3 calc(100 * var(--t));
    column-gap: 0;
  }

  /* 3 x 8 on a phone, 4 x 6 on a computer, read downwards; an even count of rows each time, so the stripes meet. */
  .word-grid__word {
    display: flex;
    align-items: center;
    gap: calc(0.42 * 1em);
    box-sizing: border-box;
    min-block-size: calc(50 * var(--u));
    padding-inline-start: calc(9 * var(--u));
    font-size: clamp(15 * var(--t), 5.9cqi - 3.9px, 19 * var(--t));
    break-inside: avoid;
  }

  .word-grid__word:nth-child(odd) {
    background-color: color-mix(in srgb, var(--_strong) 60%, var(--_f));
  }

  .word-grid__word small {
    flex: none;
    min-inline-size: 2ch;
    color: var(--_quiet);
    font-size: max(12px, 0.65em);
    font-weight: var(--sheet-firm);
    font-variant-numeric: tabular-nums;
    text-align: end;
  }

  .word-grid__word code {
    font-family: var(--font);
    font-weight: var(--sheet-bold);
  }

  /* Welcome. */
  .pile--welcome .pile__sheet {
    align-items: center;
    justify-content: center;
    padding-block-start: calc(58 * var(--u));
  }

  .pile__mark {
    inline-size: min(calc(230 * var(--u)), 63vw, calc((var(--_view) - 288px) * 0.41));
    aspect-ratio: 1;
  }

  .pile--welcome .pile__title {
    --_size: min(calc(54 * var(--t)), 70px, 15vw);

    min-block-size: 0;
    padding: calc(20 * var(--u)) 0;
    text-align: center;
  }

  .pile--welcome .pile__title-text {
    flex: none;
  }

  .pile--welcome .pile__way {
    padding-block-start: calc(21 * var(--u));
    font-size: calc(21 * var(--t));
  }

  /* The app has a third sheet (network) here; so does a browser with several accounts. */
  .pile--welcome .pile__way--have {
    min-block-size: calc(180 * var(--u) + var(--app-safe-bottom));
  }

  .pile--welcome .pile__way--have:not(:last-of-type) {
    min-block-size: calc(80 * var(--u) + var(--_over));
  }

  .pile--welcome .pile__way--other {
    min-block-size: calc(100 * var(--u) + var(--app-safe-bottom));
    font-size: calc(17 * var(--t));
  }

  .pile--welcome .pile__way--create {
    min-block-size: calc(108 * var(--u) + var(--_over));
    padding-block-start: calc(36 * var(--u));
    font-size: calc(30 * var(--t));
  }

  /* A picture that fills what the pile leaves; its panel never takes its colour. */
  .pile__picture {
    display: grid;
    z-index: var(--sheet-z);
    flex: 1 1 0;
    place-items: center;
    min-block-size: calc(260 * var(--u) + var(--_over));
    margin-block-start: calc(-1 * var(--_over));
    overflow: hidden;
    contain: size;
  }

  .pile__picture > * {
    grid-area: 1 / 1;
  }

  .pile__picture img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .pile__initial {
    padding-block-end: var(--_over);
    font-size: min(calc(260 * var(--u)), 40vh);
    font-weight: var(--sheet-bold);
    line-height: 1;
  }

  .pile--photo .pile__sheet {
    flex: none;
  }

  .pile--photo .pile__foot::before {
    flex: none;
    block-size: calc(22 * var(--u));
  }

  .pile--photo .pile__foot::after {
    flex: none;
    block-size: calc(12 * var(--u) + var(--app-safe-bottom));
  }

  .pile--photo:not(.is-refused) .pile__title {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    min-block-size: 0;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* The approved drawing changes here, between two window classes. */
  /* stylelint-disable-next-line qxp/media-width -- 900 x 560 */
  @media (min-width: 900px) and (min-height: 560px) {
    .pile {
      --u: clamp(0.8px, min(100vw / 1240, 100vh / 740), 1.5px);
      --t: calc(var(--u) + 0.0625rem - 1px);
      --k: 1.94;
      --help: 20;
      --_over: calc(28 * var(--u));
      --_side: calc(60 * var(--u));
    }

    .pile__body {
      flex-direction: row;
    }

    .pile__sheet,
    .pile__spine,
    .pile__picture,
    .pile__way {
      margin-block-start: 0;
      margin-inline-start: calc(-1 * var(--_over));
      border-radius: var(--_over) 0 0 var(--_over);
    }

    .pile__spine ~ .pile__sheet,
    .pile__spine,
    .pile__way {
      border-width: 0 0 0 1.5px;
    }

    .pile__rail {
      flex-direction: column;
      align-items: center;
      inline-size: calc(132 * var(--u) + var(--_over));
      block-size: auto;
      padding: calc(36 * var(--u)) var(--_over) 0 0;
    }

    .pile__logo {
      inline-size: calc(76 * var(--u));
      block-size: calc(76 * var(--u));
      margin: 0;
    }

    .pile__back {
      position: sticky;
      inset-block-end: 0;
      inline-size: 100%;
      block-size: calc(124 * var(--u));
      --_icon: calc(40 * var(--u));
    }

    .pile__spine {
      flex-flow: column nowrap;
      align-items: center;
      justify-content: flex-end;
      inline-size: calc(72 * var(--u) + var(--_over));
      block-size: auto;
      padding: calc(44 * var(--u)) var(--_over) calc(44 * var(--u)) 0;
    }

    /* Read upwards, as on the back of a book. */
    .pile__spine b {
      max-inline-size: calc(400 * var(--u));
      font-size: calc(27 * var(--u));
      line-height: calc(40 * var(--u));
      writing-mode: vertical-rl;
      rotate: 180deg;
    }

    .pile__spine-login {
      display: none;
    }

    .pile__spine--dots {
      gap: calc(7.8 * var(--u));
    }

    .pile__spine--dots i {
      inline-size: calc(11.2 * var(--u));
      block-size: calc(11.2 * var(--u));
    }

    .pile__sheet {
      flex: 1 1 0;
    }

    .pile__sheet:has(~ .pile__way) {
      padding-block-end: 0;
      padding-inline-end: var(--_over);
    }

    .pile__title,
    .is-bare .pile__title {
      --_size: calc(72 * var(--t));
      --_icon: calc(62 * var(--t));

      gap: calc(16 * var(--u));
      min-block-size: calc(160 * var(--u));
      padding: calc(16 * var(--u)) var(--_side);
    }

    .is-refused .pile__title:has(.m3-icon) {
      align-items: center;
    }

    .is-refused .pile__title .m3-icon {
      margin: 0;
    }

    .pile__title-text {
      --fit-min: 0.61;

      line-height: var(--sheet-line-tight);
    }

    .is-bare .pile__sheet {
      padding-block-start: 0;
    }

    .is-bare .pile__title {
      padding-inline-end: calc(170 * var(--u));
    }

    .is-bare .pile__rail {
      inset: calc(44 * var(--u)) calc(var(--_ways, 296) * var(--u)) auto auto;
      inline-size: auto;
    }

    .pile__body:has(.pile__way ~ .pile__way) {
      --_ways: 532;
    }

    /* The fields share the height that is left. */
    .pile__in {
      flex: 1 0 auto;
      grid-auto-rows: 1fr;
      gap: calc(4 * var(--u));
    }

    .pile--plain .pile__in:has(.big-field__hint) {
      grid-template-rows: 1.2fr 1fr;
    }

    .pile--short .pile__in:has(.big-field--area) {
      grid-template-rows: auto 1fr;
      grid-auto-rows: auto;
    }

    .pile__in p {
      font-size: calc(24 * var(--t));
    }

    .pile--words .pile__in {
      grid-auto-rows: auto;
      align-content: start;
      gap: 0;
    }

    .word-grid__columns {
      padding-inline: calc(44 * var(--u));
      columns: 4 calc(140 * var(--t));
    }

    .word-grid__word {
      padding: 0;
      min-block-size: max(calc(44 * var(--u)), calc((var(--_view) - 386 * var(--u)) / 6));
      font-size: clamp(20 * var(--t), 3.75cqi - 3.5 * var(--u), 31 * var(--t));
    }

    /* The stripes of the outer columns go on to the edges of the sheet. */
    .word-grid__word:nth-child(-2n + 5) {
      box-shadow: calc(-44 * var(--u)) 0 0 color-mix(in srgb, var(--_strong) 60%, var(--_f));
    }

    .word-grid__word:nth-child(2n + 19) {
      box-shadow: calc(44 * var(--u)) 0 0 color-mix(in srgb, var(--_strong) 60%, var(--_f));
    }

    .pile .big-field {
      min-block-size: calc(110 * var(--u));
    }

    .pile .big-field__box {
      padding-block: calc(22 * var(--u)) calc(14 * var(--u));
    }

    .pile .big-field__label,
    .pile .big-field__count {
      font-size: calc(24 * var(--t));
    }

    .pile .big-field__hint {
      padding-block-end: calc(18 * var(--u));
      font-size: calc(20 * var(--t));
    }

    .pile .big-field__eye {
      margin-inline-end: calc(40 * var(--u));
      --_icon: calc(48 * var(--u));
    }

    .pile--short {
      --k: 1.62;
    }

    .pile .big-field--name .big-field__line {
      --t: var(--u);
    }

    .pile__status {
      gap: calc(10 * var(--u));
      padding-block-start: calc(18 * var(--u));
      font-size: calc(23 * var(--t));
      --_icon: calc(32 * var(--t));
    }

    .pile__status.is-strong {
      font-size: calc(24 * var(--t));
    }

    .pile__foot {
      flex: none;
      align-items: flex-start;
      padding-inline: var(--_side);
    }

    .pile__foot::before,
    .pile__foot::after {
      flex: none;
      block-size: calc(48 * var(--u));
      max-block-size: none;
    }

    :where(.pile__status:not(:has(> span:empty))) + .pile__foot::before {
      block-size: calc(30 * var(--u));
    }

    .pile__main {
      max-inline-size: calc(1040 * var(--u));
      min-block-size: calc(104 * var(--u));
      font-size: calc(31 * var(--t));
    }

    .pile__way,
    .pile__way:last-of-type,
    .is-keyboard-open .pile__way:last-of-type {
      flex-direction: column;
      inline-size: calc(236 * var(--u) + var(--_over));
      min-block-size: 0;
      padding: calc(52 * var(--u)) calc(22 * var(--u) + var(--_over)) calc(22 * var(--u)) calc(34 * var(--u));
      font-size: calc(32 * var(--t));
      --_icon: calc(46 * var(--u));
    }

    .pile__way:last-of-type {
      inline-size: calc(236 * var(--u));
      padding-inline-end: calc(22 * var(--u));
    }

    .pile__way-text {
      flex: none;
      inline-size: 100%;
    }

    .pile--welcome .pile__sheet {
      flex: 580 1 0;
      padding-block: 0;
    }

    .pile__mark {
      inline-size: calc(340 * var(--u));
    }

    .pile--welcome .pile__title {
      --_size: calc(104 * var(--u));

      min-block-size: 0;
      padding: calc(44 * var(--u)) 0 0;
    }

    .pile--welcome .pile__way {
      flex: 372 1 0;
      min-block-size: 0;
      padding-block-start: calc(50 * var(--u));
      font-size: calc(38 * var(--t));
    }

    .pile--welcome .pile__way--have:not(:last-of-type) {
      flex-grow: 194;
      min-block-size: 0;
    }

    .pile--welcome .pile__way--create {
      flex-grow: 288;
      padding-inline-start: calc(36 * var(--u));
      font-size: calc(62 * var(--t));
    }

    .pile--welcome .pile__way--other {
      flex-grow: 178;
      font-size: calc(26 * var(--t));
    }

    .pile__initial {
      padding: 0 var(--_over) 0 0;
      font-size: calc(460 * var(--u));
    }

    .pile__picture {
      min-block-size: 0;
    }

    .pile--photo .pile__sheet {
      flex: 0 0 calc(400 * var(--u));
    }

    .pile--photo .pile__title,
    .pile--photo:not(.is-refused) .pile__title {
      --_size: calc(56 * var(--t));

      position: static;
      flex: 1 0 auto;
      align-items: flex-start;
      inline-size: auto;
      block-size: auto;
      padding: calc(60 * var(--u)) calc(40 * var(--u));
      clip-path: none;
    }

    .pile--photo .pile__foot {
      align-items: center;
      padding-inline: calc(36 * var(--u));
    }

    .pile--photo .pile__main {
      min-block-size: calc(96 * var(--u));
      font-size: calc(26 * var(--t));
    }

    .pile__link {
      margin-block: calc(34 * var(--u)) calc(20 * var(--u));
      font-size: calc(27 * var(--t));
    }
  }
}
</style>
