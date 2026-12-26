<script setup lang="ts">
/**
 * The one emoji picker (composer and reactions): search by CLDR name in the
 * interface language, a skin tone applied to every emoji that has one,
 * recently used emoji, one tab per Unicode group. Choosing an emoji keeps
 * the picker open, so several can follow. Only fully-qualified RGI emoji,
 * the list the core accepts for reactions. No box of its own: it takes the
 * colour of the surface it is on, and the open tab is that surface coming
 * down into the strip.
 *
 * A group has up to four hundred emoji and a search eight hundred: the cells
 * are plain elements, painted only near the window (`content-visibility`),
 * with one listener for the animation of the one pointed at and one tab stop.
 */
import { computed, inject, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { tabWithin } from "@/ui/focusTrap";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { addReaction, schedule, search as searchSymbol } from "@/ui/icons/symbols";
import { RGI_EMOJI_GROUPS } from "@/emoji/rgi";
import { isEmoji } from "@/qxp2/decode";
import { useEmojiPrefs } from "@/emoji/prefs";
import { attachEmoji, releaseEmoji } from "@/emoji/animate";
import { nextCell } from "@/emoji/cells";
import { loadEmojiNames, SKIN_TONES, withTone, type EmojiNames } from "@/emoji/names";

const props = defineProps<{ label?: string; /** Reactions offered above the search. */ quick?: readonly string[] }>();
const emit = defineEmits<{ pick: [emoji: string]; close: [] }>();

const { t, locale } = inject<ReturnType<typeof useI18n>>("i18n") ?? useI18n();

const TONE = /[\u{1F3FB}-\u{1F3FF}]/gu;
const GROUPS = RGI_EMOJI_GROUPS.map((g) => ({ id: g.id, emoji: g.emoji.split(" ").filter((e) => !/[\u{1F3FB}-\u{1F3FF}]/u.test(e)) }));
const ALL = GROUPS.flatMap((g) => g.emoji);
const TONE_OPTIONS = ["", ...SKIN_TONES];
const query = ref("");
// Recents and tone are kept by the core, in its sealed state.
const prefs = useEmojiPrefs();
const { recent, tone } = prefs;
const groupId = ref(recent.value.length ? "recent" : "smileys");
const stopFirst = watch(recent, (list) => {
  if (list.length && groupId.value === "smileys" && !query.value) groupId.value = "recent";
  stopFirst();
});
const names = ref<EmojiNames | null>(null);

watch(locale, (lang) => {
  void loadEmojiNames(lang).then((loaded) => {
    names.value = loaded;
  });
}, { immediate: true });

const searching = computed(() => query.value.trim() !== "");

const shown = computed(() => {
  if (searching.value) {
    const loaded = names.value;
    const q = query.value.trim();
    return ALL.filter((e) => e === q || (loaded?.matches(e, q) ?? false)).map((e) => withTone(e, tone.value));
  }
  if (groupId.value === "recent") return recent.value;
  return (GROUPS.find((g) => g.id === groupId.value) ?? GROUPS[0])?.emoji.map((e) => withTone(e, tone.value)) ?? [];
});

const heading = computed(() => (searching.value ? "" : groupLabel(groupId.value)));

function groupLabel(id: string): string {
  return id === "recent" ? t("composer.emojiRecent") : t(`shell.reactions.groups.${id}`);
}

function nameOf(emoji: string): string {
  return names.value?.name(emoji.replace(TONE, "")) ?? emoji;
}

const root = useTemplateRef<HTMLElement>("root");
/** The six tones are over the search field; choosing one folds them. */
const tones = ref(false);
async function openTones(): Promise<void> {
  tones.value = true;
  await nextTick();
  root.value?.querySelector<HTMLElement>(".emoji-picker__tone[aria-pressed=true]")?.focus();
}
async function setTone(option: string): Promise<void> {
  prefs.setTone(option);
  tones.value = false;
  await nextTick();
  root.value?.querySelector<HTMLElement>(".emoji-picker__hand")?.focus();
}

/** One tab stop for the tabs and one for the emoji: the arrows go from there. */
function onArrows(event: KeyboardEvent, selector: string, across = false): void {
  if (!(event.currentTarget instanceof HTMLElement)) return;
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>(selector)];
  const from = all.findIndex((el) => el === document.activeElement);
  const top = all[0]?.offsetTop;
  const columns = across ? all.length : Math.max(1, all.findIndex((el) => el.offsetTop !== top));
  const to = from < 0 ? null : nextCell(event.key, from, all.length, across || all.at(-1)?.offsetTop === top ? all.length : columns);
  if (to === null) return;
  event.preventDefault();
  const next = all[to];
  all[from]?.setAttribute("tabindex", "-1");
  next?.setAttribute("tabindex", "0");
  next?.focus();
  if (across) next?.click();
}

/** The emoji pointed at moves. */
let moving: HTMLElement | null = null;
function animate(event: Event): void {
  const at = event.type === "pointerleave" || !(event.target instanceof Element) ? null : event.target.closest(".emoji-picker__cell, .emoji-picker__tab")?.querySelector<HTMLElement>(".emoji") ?? null;
  if (at === moving) return;
  if (moving) releaseEmoji(moving);
  moving = at;
  if (at) attachEmoji(at);
}
onBeforeUnmount(() => moving && releaseEmoji(moving));

const results = useTemplateRef<HTMLElement>("results");
watch([groupId, query], () => results.value?.scrollTo(0, 0), { flush: "post" });

function pick(emoji: string): void {
  if (isEmoji(emoji)) prefs.use(emoji);
  emit("pick", emoji);
}
</script>

<template>
  <div ref="root" class="emoji-picker" role="dialog" :aria-label="props.label ?? t('composer.emoji')" @keydown.tab="root && tabWithin(root, $event)" @pointerover="animate" @pointerleave="animate">
    <div v-if="quick" class="emoji-picker__quick" role="group" :aria-label="t('message.react')">
      <button v-for="emoji in quick" :key="emoji" type="button" class="emoji-picker__fast m3-ring-in" :aria-label="t('shell.message.reactWith', { emoji })" @click="pick(emoji)"><span class="emoji">{{ emoji }}</span></button>
      <button type="button" class="emoji-picker__fast is-open m3-ring-in" :aria-label="t('message.moreReactions')" aria-expanded="true" @click="emit('close')"><MaterialSymbol class="m3-icon" :icon="addReaction" /></button>
    </div>

    <div v-if="tones" class="emoji-picker__tones" role="group" :aria-label="t('composer.skinTone')" @keydown.esc.stop.prevent="setTone(tone)">
      <button v-for="option in TONE_OPTIONS" :key="option" type="button" class="emoji-picker__tone m3-ring-in" :aria-pressed="tone === option" :aria-label="option ? nameOf(option) : t('composer.skinToneDefault')" @click="setTone(option)"><span class="emoji">{{ withTone("✋", option) }}</span></button>
    </div>
    <div v-else class="emoji-picker__head">
      <label class="emoji-picker__search">
        <MaterialSymbol class="m3-icon" :icon="searchSymbol" />
        <input v-model="query" type="text" class="emoji-picker__search-input" :placeholder="t('composer.emojiSearch')" :aria-label="t('composer.emojiSearch')" autocomplete="off" spellcheck="false" />
      </label>
      <button type="button" class="emoji-picker__hand m3-ring-in" :aria-label="t('composer.skinTone')" aria-expanded="false" @click="openTones"><span class="emoji">{{ withTone("✋", tone) }}</span></button>
    </div>

    <div ref="results" class="emoji-picker__results" :role="searching ? undefined : 'tabpanel'" :aria-label="heading || undefined">
      <p v-if="heading" class="emoji-picker__heading" aria-hidden="true">{{ heading }}</p>
      <p v-if="searching && !shown.length && names" class="emoji-picker__none" role="status">{{ t("composer.emojiNoResult") }}</p>
      <div v-else :key="searching ? '' : groupId" class="emoji-picker__grid" @keydown="onArrows($event, '.emoji-picker__cell')">
        <button v-for="(emoji, n) in shown" :key="emoji" type="button" class="emoji-picker__cell m3-ring-in" :tabindex="n ? -1 : 0" :aria-label="nameOf(emoji)" :title="nameOf(emoji)" @click="pick(emoji)"><span class="emoji motion-state motion-standard">{{ emoji }}</span></button>
      </div>
    </div>

    <div v-if="!searching" class="emoji-picker__tabs" role="tablist" :aria-label="t('composer.emoji')" @keydown="onArrows($event, '.emoji-picker__tab', true)">
      <button v-for="g in recent.length ? [{ id: 'recent', emoji: [''] }, ...GROUPS] : GROUPS" :key="g.id" type="button" class="emoji-picker__tab m3-ring-in" role="tab" :aria-selected="groupId === g.id" :tabindex="groupId === g.id ? 0 : -1" :aria-label="groupLabel(g.id)" :title="groupLabel(g.id)" @click="groupId = g.id">
        <MaterialSymbol v-if="g.id === 'recent'" class="m3-icon" :icon="schedule" /><span v-else class="emoji">{{ g.emoji[0] }}</span>
      </button>
    </div>
  </div>
</template>

<style>
@layer components {
  .emoji-picker {
    --_p: var(--_f, var(--c-surface-container));
    --_hollow: var(--_strong, var(--c-surface-container-lowest));

    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 384px;
    max-block-size: 50dvh;
    overflow: hidden;
    background-color: var(--_p);
    color: var(--_ink, var(--c-on-surface));
    font-family: var(--font);
  }

  .emoji-picker button {
    display: grid;
    place-items: center;
    min-inline-size: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    line-height: 1;
    cursor: pointer;
  }

  .emoji-picker .emoji {
    vertical-align: 0;
  }

  .emoji-picker__quick {
    display: grid;
    flex: none;
    grid-template-columns: repeat(auto-fit, minmax(48px, 1fr));
    gap: calc(4 * var(--u));
    padding: calc(12 * var(--u)) calc(12 * var(--u)) 0;
  }

  .emoji-picker .emoji-picker__fast {
    block-size: 52px;
    border-radius: calc(26 * var(--u));
    background-color: var(--_hollow);
    font-size: calc(25 * var(--u));
  }

  .emoji-picker .is-open {
    background-color: color-mix(in srgb, currentcolor 25%, var(--_p));
    --_icon: 24px;
  }

  .emoji-picker__head,
  .emoji-picker__tones {
    display: flex;
    flex: none;
    gap: calc(8 * var(--u));
    padding: calc(8 * var(--u)) calc(12 * var(--u)) calc(4 * var(--u));
  }

  .emoji-picker__search {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: calc(12 * var(--u));
    min-inline-size: 0;
    padding-inline: calc(18 * var(--u));
    border-radius: calc(24 * var(--u));
    background-color: var(--_hollow);
    --_icon: 20px;
  }

  .emoji-picker__search:focus-within {
    outline: var(--focus-width) solid currentcolor;
    outline-offset: -3px;
  }

  .emoji-picker__search-input {
    flex: 1 1 auto;
    min-inline-size: 0;
    block-size: 48px;
    padding: 0;
    border: 0;
    outline: none;
    background: none;
    color: inherit;
    font: var(--sheet-firm) max(16px, calc(16 * var(--t))) / var(--sheet-line) var(--font);
  }

  .emoji-picker__search-input::placeholder {
    color: var(--_quiet, var(--c-on-surface-variant));
    opacity: 1;
  }

  .emoji-picker .emoji-picker__hand {
    flex: none;
    inline-size: 48px;
    block-size: 48px;
    border-radius: 50%;
    background-color: var(--_hollow);
    font-size: calc(24 * var(--u));
  }

  .emoji-picker__tones {
    gap: 0;
  }

  .emoji-picker .emoji-picker__tone {
    flex: 1 1 0;
    block-size: 48px;
    background-color: var(--_hollow);
    font-size: calc(23 * var(--u));
  }

  .emoji-picker .emoji-picker__tone:first-child {
    border-radius: calc(24 * var(--u)) 0 0 calc(24 * var(--u));
  }

  .emoji-picker .emoji-picker__tone:last-child {
    border-radius: 0 calc(24 * var(--u)) calc(24 * var(--u)) 0;
  }

  .emoji-picker__tone > .emoji {
    display: grid;
    place-items: center;
    inline-size: 44px;
    block-size: 44px;
    border-radius: 50%;
  }

  .emoji-picker__tone[aria-pressed="true"] > .emoji {
    outline: 3px solid currentcolor;
    outline-offset: -3px;
  }

  .emoji-picker__results {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    padding: 0 calc(12 * var(--u)) calc(8 * var(--u));
    overflow: hidden auto;
    overscroll-behavior: contain;
  }

  .emoji-picker__heading {
    margin: 0;
    padding: calc(8 * var(--u)) calc(6 * var(--u)) calc(4 * var(--u));
    font-size: calc(13 * var(--t));
    font-weight: var(--sheet-firm);
    line-height: var(--sheet-line);
  }

  .emoji-picker__none {
    margin: auto;
    font-size: calc(20 * var(--t));
    font-weight: var(--sheet-bold);
    text-align: center;
  }

  .emoji-picker__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(48px, 1fr));
  }

  .emoji-picker .emoji-picker__cell {
    block-size: 50px;
    border-radius: calc(16 * var(--u));
    font-size: calc(27.5 * var(--u));
    content-visibility: auto;
    contain-intrinsic-size: auto 50px;
  }

  @media (hover: hover) {
    .emoji-picker .emoji-picker__cell:hover {
      background-color: var(--_hollow);
    }
  }

  .emoji-picker .emoji-picker__cell:focus-visible,
  .emoji-picker .emoji-picker__tab:focus-visible,
  .emoji-picker .emoji-picker__tone:focus-visible,
  .emoji-picker .emoji-picker__hand:focus-visible,
  .emoji-picker .emoji-picker__fast:focus-visible {
    outline: 3px solid currentcolor;
    outline-offset: -4px;
  }

  .emoji-picker__cell:active > .emoji {
    scale: 1.35;
  }

  /* The strip of tabs: a hollow, and the open tab the panel coming down into it. */
  .emoji-picker__tabs {
    display: flex;
    flex: none;
    padding-block-end: calc(4 * var(--u));
    overflow: auto hidden;
    background-color: var(--_hollow);
    scrollbar-width: none;
  }

  .emoji-picker .emoji-picker__tab {
    position: relative;
    flex: 1 0 48px;
    block-size: 52px;
    border-radius: 0 0 calc(20 * var(--u)) calc(20 * var(--u));
    font-size: calc(22 * var(--u));
    --_icon: 24px;
  }

  .emoji-picker .emoji-picker__tab[aria-selected="true"] {
    background-color: var(--_p);
  }

  .emoji-picker__tab[aria-selected="true"]::before,
  .emoji-picker__tab[aria-selected="true"]::after {
    position: absolute;
    inset-block-start: 0;
    inline-size: 12px;
    block-size: 12px;
    background: radial-gradient(circle at 0 100%, transparent 12px, var(--_p) 12.5px);
    content: "";
    pointer-events: none;
  }

  .emoji-picker__tab[aria-selected="true"]::before {
    inset-inline-end: 100%;
  }

  .emoji-picker__tab[aria-selected="true"]::after {
    inset-inline-start: 100%;
    background: radial-gradient(circle at 100% 100%, transparent 12px, var(--_p) 12.5px);
  }

  @media (width >= 840px) {
    .emoji-picker {
      block-size: 476px;
      max-block-size: calc(100dvh - 180px);
    }
  }
}
</style>
