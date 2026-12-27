<script setup lang="ts">
/**
 * Apparence: each choice is made under a live picture of the last chat, and
 * the whole app follows at once (the appearance store, this device only).
 */
import { computed, ref, useTemplateRef } from "vue";
import { dateFormat } from "@/utils/intl";
import { LOCALE_LABELS, useI18n } from "@/composables/useI18n";
import HugeBubbles from "@/features/settings/HugeBubbles.vue";
import HugeRow from "@/features/settings/HugeRow.vue";
import type { Subject } from "@/features/settings/types";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check, darkMode, keyboardArrowDown, language, lightMode, palette } from "@/ui/icons/symbols";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import Slider from "@/ui/m3/Slider.vue";
import SwatchRow from "@/ui/m3/SwatchRow.vue";
import Switch from "@/ui/m3/Switch.vue";
import { ACCENT_SEEDS } from "@/design/accents.generated";
import {
  ACCENT_NAMES, APPEARANCE_DEFAULTS, appearance, BLUR_STOPS, CONTRAST_LEVELS, CORNERS, DENSITIES, DIM_STOPS, MESSAGE_LAYOUTS, MOTION_LEVELS, PRESETS, setAppearance, setWallpaperImage, TEXT_SIZES, WALLPAPERS,
  type AccentName, type Appearance, type PresetName,
} from "@/shell/theme";
import LivePreview from "./LivePreview.vue";

const open = defineModel<string>("open", { required: true });
defineEmits<{ back: [] }>();
const { t, locale, availableLocales } = useI18n();
const x = (key: string, params?: Record<string, string>) => t(`prefs.x.${key}`, params);
const more = ref(false);
const languages = ref(false);
const picker = useTemplateRef<HTMLInputElement>("picker");

const subjects = computed<Subject[]>(() => [
  { id: "theme", label: x("dark"), sheet: "still", opened: "steel", edge: "top", icon: darkMode },
  { id: "colour", label: x("colour"), sheet: "steel", edge: "top" },
  { id: "text", label: x("text"), sheet: "gold", opened: "steel", edge: "bottom" },
  { id: "bubbles", label: x("bubbles"), sheet: "red", opened: "steel", edge: "bottom" },
  { id: "wall", label: x("wall"), sheet: "slate", opened: "steel", edge: "top" },
]);

const themes = computed(() => (["dark", "light", "system"] as const).map((value) => ({ value, label: x(value === "system" ? "auto" : value), ...(value === "system" ? {} : { icon: value === "dark" ? darkMode : lightMode, keepIcon: true }) })));
/** At night only: the rest of the day it is light, so none of the two is chosen for good. */
const theme = computed(() => (appearance.theme === "time" ? "system" : appearance.theme));
const contrasts = computed(() => CONTRAST_LEVELS.map((value) => ({ value, label: x({ standard: "contrastStandard", medium: "contrastMedium", high: "contrastHigh" }[value]) })));
const hour = (h: number) => dateFormat(locale.value, { hour: "numeric" }).format(new Date(2026, 0, 1, h));
const nights = computed(() => [{ value: "never", label: x("never") }, { value: "time", label: x("hours", { from: hour(appearance.darkFrom), to: hour(appearance.lightFrom) }) }]);
const hourText = (h: number) => hour(h);

const swatches = computed(() => ACCENT_NAMES.filter((name): name is Exclude<AccentName, "custom"> => name !== "custom").map((value) => ({ value, label: t(`prefs.ap.accent.${value}`), color: ACCENT_SEEDS[value] ?? appearance.seed })));
const presetNames = Object.keys(PRESETS).filter((name): name is PresetName => Object.hasOwn(PRESETS, name));
const presets = computed(() => presetNames.map((value) => ({ value, label: x(value), color: ACCENT_SEEDS[PRESETS[value].accent] ?? appearance.seed })));
/** The preset whose every field matches, so the group shows one as chosen. */
const preset = computed(() => presetNames.find((name) => Object.entries(PRESETS[name]).every(([k, v]) => Reflect.get(appearance, k) === v)) ?? "");

const layouts = computed(() => MESSAGE_LAYOUTS.map((value) => ({ value, label: x(value) })));
const densities = computed(() => DENSITIES.map((value) => ({ value, label: x({ compact: "listsCompact", normal: "listsNormal", comfortable: "listsRoomy" }[value]) })));
const motions = computed(() => MOTION_LEVELS.map((value) => ({ value, label: x({ full: "motionFull", reduced: "motionReduced", off: "motionOff" }[value]) })));
const walls = computed(() => WALLPAPERS.map((value) => ({ value, label: x({ none: "wallNone", dots: "wallDots", grid: "wallGrid", image: "wallImage" }[value]) })));
const locales = computed(() => availableLocales.map((value) => ({ value, label: LOCALE_LABELS[value] ?? value })));
const percent = (n: number) => t("prefs.ap.textSizeValue", { value: String(n) });
const cornerText = (i: number) => t(`prefs.ap.corners.${CORNERS[i] ?? "medium"}`);

const set = (patch: Partial<Appearance>) => setAppearance(patch);
function setAccent(value: string): void {
  const accent = ACCENT_NAMES.find((name) => name === value);
  if (accent) set({ accent });
}
function setPreset(value: string): void {
  const name = presetNames.find((n) => n === value);
  if (name) set({ ...PRESETS[name] });
}
function setSeed(event: Event): void {
  if (event.target instanceof HTMLInputElement) set({ accent: "custom", seed: event.target.value });
}
function setWall(value: Appearance["wallpaper"]): void {
  // A picture is chosen each time; the wall changes once it is read.
  if (value === "image") picker.value?.click();
  else set({ wallpaper: value });
}
function onPicked(event: Event): void {
  if (!(event.target instanceof HTMLInputElement)) return;
  const file = event.target.files?.[0];
  event.target.value = "";
  if (file) void setWallpaperImage(file).catch(() => undefined);
}
</script>

<template>
  <HugeBubbles v-model:open="open" page="appearance" sheet="steel" fill :title="t('prefs.section.appearance')" :subjects="subjects" data-appearance @update:open="more = false" @back="$emit('back')">
    <template #wait-colour><span class="ap-dots" aria-hidden="true"><i v-for="name in ['blue', 'emerald', 'amber']" :key="name" :style="{ backgroundColor: ACCENT_SEEDS[name as AccentName] }"></i></span></template>
    <template #wait-wall><span class="ap-wall message-list" aria-hidden="true"></span></template>
    <template #theme>
      <div class="huge__pair">
        <LivePreview />
        <div class="huge__choices">
          <ChoiceGroup class="ap-theme" :model-value="theme" :options="themes" :label="t('prefs.row.AP01')" data-row="AP01" @update:model-value="set({ theme: $event })" />
          <h4>{{ x("contrast") }}</h4>
          <ChoiceGroup class="is-three" :model-value="appearance.contrast" :options="contrasts" :label="x('contrast')" data-row="AP05" @update:model-value="set({ contrast: $event })" />
          <Switch :model-value="appearance.pureBlack" data-row="AP06" @update:model-value="set({ pureBlack: $event })">{{ x("black") }}</Switch>
          <h4>{{ x("night") }}</h4>
          <ChoiceGroup class="is-stack" :model-value="appearance.theme === 'time' ? 'time' : 'never'" :options="nights" :label="x('night')" data-row="AP02" @update:model-value="set({ theme: $event === 'time' ? 'time' : 'system' })" />
          <template v-if="appearance.theme === 'time'">
            <Slider big :model-value="appearance.darkFrom" :min="0" :max="23" :label="x('darkFrom')" :value-text="hourText" @update:model-value="set({ darkFrom: $event })" />
            <Slider big :model-value="appearance.lightFrom" :min="0" :max="23" :label="x('darkTo')" :value-text="hourText" @update:model-value="set({ lightFrom: $event })" />
          </template>
        </div>
      </div>
    </template>
    <template #colour>
      <div class="huge__pair">
        <LivePreview />
        <div class="huge__choices">
          <SwatchRow class="ap-colours" :model-value="appearance.accent" :options="swatches" :label="t('prefs.row.AP03')" data-row="AP03" @update:model-value="setAccent">
            <label :class="['m3-swatch', 'ap-custom', 'm3-interactive', { 'is-selected': appearance.accent === 'custom' }]" :style="{ '--_swatch': appearance.accent === 'custom' ? appearance.seed : 'var(--_strong)' }">
              <span class="m3-swatch__ring m3-ring" aria-hidden="true"></span>
              <input class="ap-custom__input" type="color" :value="appearance.seed" :aria-label="x('theirLook')" @change="setSeed" />
              <MaterialSymbol class="m3-icon" :icon="appearance.accent === 'custom' ? check : palette" />
            </label>
          </SwatchRow>
          <button v-if="!more" type="button" class="huge__more" aria-expanded="false" @click="more = true">{{ x("more") }}<MaterialSymbol class="m3-icon" :icon="keyboardArrowDown" /></button>
          <template v-else>
            <h4>{{ x("ready") }}</h4>
            <ChoiceGroup class="ap-presets" :model-value="preset" :options="presets" :label="x('ready')" data-row="AP08" @update:model-value="setPreset" />
          </template>
        </div>
      </div>
    </template>
    <template #text>
      <div class="huge__pair">
        <LivePreview />
        <div class="huge__choices">
          <div class="ap-size">
            <span aria-hidden="true">Aa</span>
            <Slider big :model-value="appearance.textSize" :stops="TEXT_SIZES" :label="t('prefs.row.AP20')" :value-text="percent" data-row="AP20" @update:model-value="set({ textSize: $event })" />
            <span class="ap-size__big" aria-hidden="true">Aa</span>
          </div>
          <HugeRow :icon="language" :label="LOCALE_LABELS[locale] ?? locale" :aria-label="`${x('language')} : ${LOCALE_LABELS[locale] ?? locale}`" :aria-expanded="languages" data-row="AP30" @click="languages = !languages" />
          <ChoiceGroup v-if="languages" class="is-stack" :model-value="locale" :options="locales" :label="x('language')" @update:model-value="locale = $event" />
        </div>
      </div>
    </template>
    <template #bubbles>
      <div class="huge__pair">
        <LivePreview />
        <div class="huge__choices">
          <ChoiceGroup class="is-stack" :model-value="appearance.layout" :options="layouts" :label="t('prefs.row.AP10')" data-row="AP10" @update:model-value="set({ layout: $event })" />
          <template v-if="appearance.layout === 'bubbles'">
            <h4>{{ x("corners") }}</h4>
            <Slider big class="ap-corners" :model-value="CORNERS.indexOf(appearance.corners)" :stops="[0, 1, 2, 3]" :label="x('corners')" :value-text="cornerText" data-row="AP11" @update:model-value="set({ corners: CORNERS[$event] ?? APPEARANCE_DEFAULTS.corners })" />
          </template>
          <button v-if="!more" type="button" class="huge__more" aria-expanded="false" @click="more = true">{{ x("more") }}<MaterialSymbol class="m3-icon" :icon="keyboardArrowDown" /></button>
          <template v-else>
            <h4>{{ x("lists") }}</h4>
            <ChoiceGroup class="is-three" :model-value="appearance.density" :options="densities" :label="x('lists')" data-row="AP13" @update:model-value="set({ density: $event })" />
            <h4>{{ x("motion") }}</h4>
            <ChoiceGroup class="is-three" :model-value="appearance.motion" :options="motions" :label="x('motion')" data-row="AP22" @update:model-value="set({ motion: $event })" />
          </template>
        </div>
      </div>
    </template>
    <template #wall>
      <div class="huge__pair">
        <LivePreview />
        <div class="huge__choices">
          <ChoiceGroup :model-value="appearance.wallpaper" :options="walls" :label="x('wall')" data-row="AP15" @update:model-value="setWall" />
          <input ref="picker" type="file" accept="image/*" hidden @change="onPicked" />
          <template v-if="appearance.wallpaper !== 'none'">
            <h4>{{ x("dim") }}</h4>
            <Slider big :model-value="appearance.dim" :stops="DIM_STOPS" :label="x('dim')" :value-text="percent" @update:model-value="set({ dim: $event })" />
            <h4>{{ x("blur") }}</h4>
            <Slider big :model-value="appearance.blur" :stops="BLUR_STOPS" :label="x('blur')" :value-text="(n: number) => (n ? `${n} px` : x('sharp'))" @update:model-value="set({ blur: $event })" />
          </template>
        </div>
      </div>
    </template>
  </HugeBubbles>
</template>

<style>
@layer components {
  /* The two themes show themselves; the third is a ring and a word. Side by side only while both words fit whole. */
  .huge .m3-choice.ap-theme {
    display: flex;
    flex-wrap: wrap;
  }

  .huge .ap-theme .m3-choice__option {
    flex: 1 0 auto;
    max-inline-size: 100%;
    white-space: normal;
    min-block-size: calc(66 * var(--u));
    border-radius: calc(24 * var(--u));
    font-size: calc(20 * var(--t));
  }

  .ap-theme .m3-choice__option .m3-icon {
    display: block;
  }

  .huge .ap-theme [data-value="dark"] { background-color: var(--pure-black); color: var(--pure-white); }
  .huge .ap-theme [data-value="light"] { background-color: var(--pure-white); color: var(--pure-black); }

  :where(.huge .ap-theme) .m3-choice__option.is-selected:not([data-value="system"]) {
    outline: 3px solid var(--_ink);
    outline-offset: 4px;
  }

  .huge .ap-theme [data-value="system"] {
    /* The whole row (after the rule of the two others, which this beats); a long word at 200 % goes under its ring. */
    flex-basis: 100%;
    flex-wrap: wrap;
    justify-content: flex-start;
    min-block-size: 48px;
    padding-inline: calc(2 * var(--u));
    background: none;
    color: inherit;
    font-size: calc(16 * var(--t));
  }

  .ap-theme [data-value="system"]::before {
    box-sizing: border-box;
    inline-size: calc(26 * var(--u));
    block-size: calc(26 * var(--u));
    border: 2.5px solid var(--_quiet);
    border-radius: 50%;
    content: "";
  }

  :where(.ap-theme) [data-value="system"].is-selected::before {
    border: calc(8 * var(--u)) solid var(--sheet-ink);
  }

  .ap-dots {
    display: flex;
  }

  .ap-dots i {
    inline-size: calc(26 * var(--u));
    block-size: calc(26 * var(--u));
    border-radius: 50%;
  }

  .ap-dots i + i {
    margin-inline-start: calc(-9 * var(--u));
  }

  .huge__wait .ap-wall {
    position: relative;
    order: 1;
    flex: 1 1000 calc(150 * var(--u));
    min-inline-size: 0;
    inline-size: calc(190 * var(--u));
    block-size: calc(56 * var(--u));
    border-radius: calc(16 * var(--u));
    background-color: var(--c-surface);
  }

  .huge .ap-colours {
    justify-content: center;
    gap: calc(14 * var(--u));
    --swatch-size: calc(48 * var(--u));
  }

  .is-wide .ap-colours {
    display: grid;
    grid-template-columns: auto auto;
    gap: calc(36 * var(--u));
    --swatch-size: calc(72 * var(--u));
  }

  .huge .ap-colours .m3-swatch,
  :where(.huge) .ap-colours .m3-swatch.is-selected {
    position: relative;
    border-radius: 50%;
    color: var(--pure-black);
  }

  :where(.huge) .ap-colours .m3-swatch.is-selected {
    outline: 4px solid var(--_ink);
    outline-offset: 4px;
  }

  .huge .ap-colours .m3-swatch__ring {
    display: none;
  }

  :where(.huge) .ap-colours .ap-custom:not(.is-selected) {
    color: var(--_ink);
  }

  .ap-custom__input {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    opacity: 0;
    cursor: pointer;
  }

  .huge .ap-custom:has(:focus-visible) {
    outline: var(--focus-width) solid var(--_ink);
    outline-offset: 4px;
  }

  .ap-size {
    display: flex;
    align-items: center;
    gap: calc(14 * var(--u));
    font-weight: var(--sheet-bold);
    font-size: calc(17 * var(--u));
  }

  .ap-size .m3-slider {
    flex: 1 1 auto;
    min-inline-size: 0;
  }

  .ap-size__big {
    font-size: calc(28 * var(--u));
  }

  .ap-corners.m3-slider.is-big {
    --_room: calc(98 * var(--u));
  }
}
</style>
