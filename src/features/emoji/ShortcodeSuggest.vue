<script setup lang="ts">
/**
 * The list over the composer while a `:shortcode` is typed. The
 * composer keeps the focus (combobox pattern, as the mention list): it
 * passes its keys to `onKey` and points `aria-activedescendant` at
 * `activeId`. The skin tone of the picker applies.
 */
import { computed, ref, useId, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import Emoji from "@/ui/Emoji.vue";
import type { Emoji as EmojiText } from "@/qxp2/protocol";
import { RGI_EMOJI } from "@/emoji/rgi";
import { isEmoji } from "@/qxp2/decode";
import { loadEmojiNames, withTone, type EmojiNames } from "@/emoji/names";
import { useEmojiPrefs } from "@/emoji/prefs";
import { shortcodeCandidates } from "./shortcode";

const props = defineProps<{ query: string }>();
const emit = defineEmits<{ pick: [emoji: EmojiText]; dismiss: [] }>();
const { t, locale } = useI18n();
const listId = useId();
const active = ref(0);
const names = ref<EmojiNames | null>(null);
const prefs = useEmojiPrefs();
const BASE = RGI_EMOJI.filter((e): e is EmojiText => isEmoji(e) && !/[\u{1F3FB}-\u{1F3FF}]/u.test(e));

watch(locale, (lang) => void loadEmojiNames(lang).then((loaded) => (names.value = loaded)), { immediate: true });

const options = computed<EmojiText[]>(() => {
  const loaded = names.value;
  if (!loaded) return [];
  return shortcodeCandidates(BASE, loaded, props.query).map((e) => {
    const toned = withTone(e, prefs.tone.value);
    return isEmoji(toned) ? toned : e;
  });
});
const activeId = computed(() => (options.value.length ? `${listId}-${active.value}` : undefined));
watch(options, () => (active.value = 0));

function choose(emoji: EmojiText): void {
  prefs.use(emoji);
  emit("pick", emoji);
}

function onKey(event: KeyboardEvent): boolean {
  const count = options.value.length;
  if (event.key === "Escape") {
    emit("dismiss");
  } else if (!count) {
    return false;
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    active.value = (active.value + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
  } else if (event.key === "Enter" || event.key === "Tab") {
    const choice = options.value[active.value];
    if (choice) choose(choice);
  } else {
    return false;
  }
  event.preventDefault();
  return true;
}

defineExpose({ onKey, activeId, listId, options });
</script>

<template>
  <ul v-if="options.length" :id="listId" class="conversation-notices notice-card notice-card--info" role="listbox" :aria-label="t('composer.emojiSuggestions')" data-shortcode-list>
    <li
      v-for="(emoji, i) in options"
      :id="`${listId}-${i}`"
      :key="emoji"
      role="option"
      :aria-selected="i === active"
      :class="['m3-menu-item', { 'is-selected': i === active }]"
      data-shortcode-option
      @mousedown.prevent="choose(emoji)"
    >
      <Emoji :emoji="emoji" animate="hover" />
      <span class="m3-menu-item__label">{{ names?.name(emoji.replace(/[\u{1F3FB}-\u{1F3FF}]/gu, "")) ?? emoji }}</span>
    </li>
  </ul>
</template>
