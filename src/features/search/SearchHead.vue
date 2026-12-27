<script setup lang="ts">
/**
 * The search field, where one sentence is said: bare words, a chat, a kind,
 * each piece a button that takes itself away. Under it, once the page is
 * open, the four kinds as one joined band that never changes height. On a
 * phone the whole head takes the colour of the chat searched in.
 * Up and Down go from hit to hit, Enter opens, Backspace on no words takes
 * the last piece, Escape empties, then closes.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Avatar from "@/ui/Avatar.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { arrowBack, close, search as searchSymbol } from "@/ui/icons/symbols";
import { chatTint } from "@/ui/chatTint";
import { useI18n } from "@/composables/useI18n";
import { SHARED_MEDIA_KINDS } from "@/features/media/sharedMedia";
import type { ConversationSummary } from "@/features/chat/types";
import { chooseKind, closeFind, find, openFind, read, say, step } from "./find";
import { KIND_ICONS } from "./kinds";
import { place } from "./place";
import "./search.css";

const props = defineProps<{ chats: readonly ConversationSummary[] }>();
const { t, locale } = useI18n();
const root = ref<HTMLElement | null>(null);
const field = ref<HTMLInputElement | null>(null);
const chat = computed(() => props.chats.find((c) => c.id === find.chat));
const said = computed(() => find.text !== "" || find.chat !== null || find.kind !== null);

const words = computed({ get: () => find.text, set: (text: string) => say({ text }) });

function drop(piece: "chat" | "kind"): void {
  say({ [piece]: null });
  field.value?.focus();
}
function empty(): void {
  say({ text: "", chat: null, kind: null, after: false }, true);
  field.value?.focus();
}
function leave(): void {
  closeFind();
  field.value?.blur();
}

function onKeydown(event: KeyboardEvent): void {
  if (event.isComposing) return;
  if (event.key === "Escape") {
    if (said.value) empty();
    else leave();
    event.stopPropagation();
  } else if (event.key === "Backspace" && !find.text && (find.chat || find.kind)) drop(find.chat ? "chat" : "kind");
  else if (event.key === "ArrowDown" || event.key === "ArrowUp") step(event.key === "ArrowDown" ? 1 : -1);
  else if (event.key === "Enter") read(find.at ?? 0);
  else return;
  event.preventDefault();
}

// Opened by a button or a shortcut: the field takes the focus, wherever it was asked from.
watch(
  [() => find.open, () => find.from, () => find.chat],
  ([open]) => void (open && find.at === null && nextTick(() => field.value?.focus())),
  { immediate: true, flush: "post" }
);
/** Nothing said, and the hand goes elsewhere: the list comes back. */
function onAway(event: Event): void {
  const to = event instanceof FocusEvent ? event.relatedTarget : event.target;
  const list = root.value?.parentElement;
  if (find.open && !said.value && to instanceof Node && !list?.contains(to)) closeFind();
}
onMounted(() => document.addEventListener("pointerdown", onAway));
onBeforeUnmount(() => document.removeEventListener("pointerdown", onAway));
</script>

<template>
  <div ref="root" class="find-head" :class="{ 'is-open': find.open }" role="search" :data-sheet="find.open && chat ? 'chat' : undefined" :style="chat ? chatTint(chat.avatarSrc, chat.accent) : undefined" @focusout="onAway">
    <div class="find-head__line">
      <IconButton class="find-head__back" :icon="arrowBack" :label="t('chatList.closeSearch')" @click="leave" />
      <label class="chat-list__field find-field" :class="{ 'is-after': find.after }">
        <MaterialSymbol class="m3-icon find-field__glass" :icon="searchSymbol" />
        <button v-if="find.kind" type="button" class="find-piece is-kind m3-interactive m3-ring" :aria-label="t('msgSearch.remove', { name: t(`sharedMedia.tab.${find.kind}`) })" data-search-piece="kind" @click.prevent="drop('kind')">
          <span class="m3-state motion-state" aria-hidden="true"></span><MaterialSymbol class="m3-icon" :icon="KIND_ICONS[find.kind]" /><span class="find-piece__word m3-ellipsis">{{ t(`sharedMedia.tab.${find.kind}`) }}</span>
        </button>
        <button v-if="chat" type="button" class="find-piece m3-interactive m3-ring" :aria-label="t('msgSearch.remove', { name: chat.title || t('qxp2.unnamed') })" data-search-piece="chat" @click.prevent="drop('chat')">
          <span class="m3-state motion-state" aria-hidden="true"></span><Avatar :name="chat.title || '?'" :src="chat.avatarSrc" :accent="chat.accent" :square="(chat.kind ?? 'direct') !== 'direct'" /><span class="m3-ellipsis">{{ chat.title || t("qxp2.unnamed") }}</span>
        </button>
        <input ref="field" v-model="words" type="text" enterkeyhint="search" role="searchbox" name="chat-search" class="find-field__words" :placeholder="said ? '' : t('chatList.searchShort')" :aria-label="t('chatList.search')" autocomplete="off" autocapitalize="off" spellcheck="false" data-msg-search-input @focus="find.open || openFind()" @keydown="onKeydown" />
        <span v-if="find.at !== null" class="find-field__place" data-search-place>{{ place(t, locale) }}</span>
        <kbd v-else-if="!find.open" class="find-field__key" aria-hidden="true">{{ t("chatList.searchKey") }}</kbd>
        <IconButton v-if="find.open && said" class="find-field__empty" :icon="close" :label="t('msgSearch.empty')" data-search-empty @click.prevent="empty" />
      </label>
    </div>
    <div v-if="find.open" class="find-band" role="group" :aria-label="t('msgSearch.kinds')">
      <button v-for="kind in SHARED_MEDIA_KINDS" :key="kind" type="button" class="find-band__tile m3-interactive m3-ring-in motion-state motion-standard" :aria-pressed="find.kind === kind" :data-search-kind="kind" @click="chooseKind(kind)">
        <span class="m3-state motion-state" aria-hidden="true"></span><MaterialSymbol class="m3-icon" :icon="KIND_ICONS[kind]" />{{ t(`sharedMedia.tab.${kind}`) }}
      </button>
    </div>
  </div>
</template>
