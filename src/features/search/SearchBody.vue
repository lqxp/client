<script setup lang="ts">
/**
 * What the search found, in place of the chats: at first the last chats and
 * the recent searches; then the chats whose name matches, in their colour,
 * and the messages, each with the words found marked; for a kind, the
 * photos by month or the files, links and voice messages. Inside one chat on
 * a phone the messages stand as they do in it, under their day. Nothing
 * found: the same search with one piece less. The one being read runs into
 * its conversation.
 */
import { computed, h, onBeforeUnmount, onMounted, ref, watch, type FunctionalComponent } from "vue";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import LoadingIndicator from "@/ui/m3/LoadingIndicator.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { schedule } from "@/ui/icons/symbols";
import { chatTint } from "@/ui/chatTint";
import { useI18n } from "@/composables/useI18n";
import { dateFormat, numberFormat } from "@/utils/intl";
import AttachmentBody from "@/features/chat/AttachmentBody.vue";
import { accentFor, type Accent, type AttachmentView, type ConversationSummary } from "@/features/chat/types";
import { when } from "@/features/chatlist/when";
import { sizeText } from "@/features/media/sizeText";
import { attachments } from "@/qxp2/store/attachments";
import { avatars } from "@/qxp2/store/avatars";
import { conversations } from "@/qxp2/store/conversations";
import { groups } from "@/qxp2/store/groups";
import { session } from "@/qxp2/store/session";
import { messageView, SELF } from "@/qxp2/store/views";
import { choose, closeFind, find, loadMore, read, refresh, say, type Sentence } from "./find";
import { KIND_ICONS } from "./kinds";
import type { SearchHit } from "./search";
import { found, names, pieceIn, snippet, wordsOf, type Piece } from "./snippet";
import SentenceWords from "./SentenceWords.vue";

const props = defineProps<{ chats: readonly ConversationSummary[] }>();
const emit = defineEmits<{ /** A chat found by its name. */ chat: [id: string] }>();
const { t, locale } = useI18n();

const byId = computed(() => new Map(props.chats.map((c) => [c.id, c])));
const square = (c: ConversationSummary | undefined): boolean => (c?.kind ?? "direct") !== "direct";
const titleOf = (id: string): string => byId.value.get(id)?.title || t("qxp2.unnamed");
const tintOf = (id: string) => chatTint(byId.value.get(id)?.avatarSrc ?? "", byId.value.get(id)?.accent ?? accentFor(id));

const last = computed(() => props.chats.filter((c) => !c.archived).slice(0, 5));
const named = computed(() => (find.chat || find.kind ? [] : props.chats.filter((c) => names(c.title, wordsOf(find.text)))));
/** The last word starts a name: the chat it can become. */
const offer = computed(() => {
  const piece = find.chat || find.kind || named.value.length ? null : pieceIn(find.text, props.chats);
  return piece && { ...piece, row: byId.value.get(piece.chat) };
});
/** The members of a group found, for "6 members" under its name. */
function under(c: ConversationSummary): string {
  const group = session.state.snapshot.groups.find((g) => g.conversation === c.id);
  return group ? t("groups.members.count", { count: String(group.members) }) : c.verified ? t("qxp2.verified") : "";
}

function who(hit: SearchHit): string {
  if (hit.own) return t("msgSearch.you");
  return (hit.from === null ? "" : groups.nameOf(hit.conversation, hit.from)) || titleOf(hit.conversation);
}

/** Who wrote it, where only one chat is searched. */
function faceOf(hit: SearchHit): { name: string; src: string; accent: Accent } {
  if (hit.own) return { name: session.state.snapshot.login ?? "?", src: avatars.state.own, accent: accentFor(session.state.snapshot.login ?? "") };
  return { name: who(hit), src: "", accent: accentFor(hit.from ?? hit.conversation) };
}

const files = computed(() => {
  const now = Date.now();
  return new Map(
    find.hits.flatMap((hit): [string, AttachmentView][] => {
      if (!hit.item || find.used.kind === "links") return [];
      const { body } = messageView(hit.item.message, (key) => ({ id: key, displayName: "", avatarSrc: "", accent: accentFor(key) }), SELF, now, attachments.lookup);
      return body.kind === "attachment" ? [[hit.id, body.attachment]] : [];
    })
  );
});
function lengthOf(ms: number | undefined): string {
  if (!ms) return "";
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
/** The two lines of a file, a link or a voice message. */
function lines(hit: SearchHit): { title: string; under: string } {
  const by = find.used.chat ? who(hit) : titleOf(hit.conversation);
  if (hit.item && find.used.kind === "links") return { title: hit.item.links.join("\n"), under: by };
  const file = files.value.get(hit.id);
  if (!file) return { title: t("shell.attachment.kind.file"), under: by };
  return { title: file.name ?? t(`shell.attachment.kind.${file.kind}`), under: `${by}, ${file.kind === "voice" ? lengthOf(file.durationMs) || sizeText(locale.value, file.size) : sizeText(locale.value, file.size)}` };
}

/** Hits under a heading each time `words` changes, with their place in the list. */
function headed(words: (ms: number) => string): { title: string; hits: { hit: SearchHit; at: number }[] }[] {
  const parts: { title: string; hits: { hit: SearchHit; at: number }[] }[] = [];
  find.hits.forEach((hit, at) => {
    const title = words(hit.sentAtMs);
    if (parts[parts.length - 1]?.title !== title) parts.push({ title, hits: [] });
    parts[parts.length - 1]?.hits.push({ hit, at });
  });
  return parts;
}
const capital = (text: string): string => text.charAt(0).toLocaleUpperCase(locale.value) + text.slice(1);
const thisYear = (ms: number): boolean => new Date(ms).getFullYear() === new Date().getFullYear();
const months = computed(() => headed((ms) => capital(dateFormat(locale.value, thisYear(ms) ? { month: "long" } : { month: "long", year: "numeric" }).format(ms))));
const days = computed(() => headed((ms) => dateFormat(locale.value, thisYear(ms) ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" }).format(ms)));
const hour = (ms: number): string => dateFormat(locale.value, { hour: "numeric", minute: "2-digit" }).format(ms);

/** A text with the letters found marked: on the chat's colour, or on the ink where the row has that colour. */
const Found: FunctionalComponent<{ pieces: Piece[]; tint?: Record<string, string> | undefined }> = (p) =>
  p.pieces.map((piece) => (piece.hit ? h("mark", { class: "find-mark", ...(p.tint ? { "data-sheet": "chat", style: p.tint } : {}) }, piece.text) : piece.text));
Found.props = ["pieces", "tint"];
/** A whole name, never cut, with the letters found. */
function nameIn(name: string): Piece[] {
  const marks = found(name, find.text);
  return [...name].length === 0 ? [] : name.split("").reduce<Piece[]>((all, ch, i) => {
    const hit = marks[i] === true;
    const before = all[all.length - 1];
    if (before?.hit === hit) before.text += ch;
    else all.push({ text: ch, hit });
    return all;
  }, []);
}

function open(sentence: Sentence): void {
  say({ ...sentence }, true);
}
function openChat(id: string): void {
  closeFind();
  emit("chat", id);
}
const count = (n: number, more: boolean): string => `${numberFormat(locale.value).format(n)}${more ? "+" : ""}`;
const said = computed(() => (find.status !== "done" ? "" : find.hits.length ? t("msgSearch.found", { count: String(find.hits.length) }) : ""));

const scroll = ref<HTMLElement | null>(null);
watch(() => find.at, () => scroll.value?.querySelector(".is-read")?.scrollIntoView({ block: "nearest" }), { flush: "post" });
// A message deleted, run out or arrived: the hits follow.
watch(() => `${conversations.summaries.value.map((c) => `${c.lastAtMs}${c.lastText}`).join()}|${conversations.activeMessages.value.map((m) => m.id + m.body.kind).join()}`, refresh);

const phone = ref(false);
let query: MediaQueryList | undefined;
const onSize = (): void => void (phone.value = query?.matches ?? false);
onMounted(() => {
  query = window.matchMedia?.("(width < 600px)");
  onSize();
  query?.addEventListener("change", onSize);
});
onBeforeUnmount(() => query?.removeEventListener("change", onSize));
</script>

<template>
  <section class="find-body" :aria-label="t('msgSearch.section')" data-msg-search>
    <p class="m3-visually-hidden" role="status" data-search-said>{{ said }}</p>
    <div ref="scroll" class="find-body__scroll">
      <template v-if="find.status === 'idle' && !find.chat">
        <ul class="find-faces" :aria-label="t('msgSearch.last')">
          <li v-for="c in last" :key="c.id">
            <button type="button" class="find-face m3-interactive m3-ring-in" :data-search-face="c.id" @click="choose(c.id)">
              <span class="m3-state motion-state" aria-hidden="true"></span>
              <Avatar :name="c.title || '?'" :src="c.avatarSrc" :accent="c.accent" :square="square(c)" /><span class="m3-ellipsis">{{ c.title || t("qxp2.unnamed") }}</span>
            </button>
          </li>
        </ul>
        <ul v-if="find.recent.length" class="find-list" :aria-label="t('msgSearch.recent')">
          <li v-for="sentence in find.recent" :key="JSON.stringify(sentence)">
            <button type="button" class="find-said m3-interactive m3-ring-in" data-search-recent @click="open(sentence)">
              <span class="m3-state motion-state" aria-hidden="true"></span><MaterialSymbol class="m3-icon" :icon="schedule" /><SentenceWords :sentence="sentence" :chats="chats" />
            </button>
          </li>
        </ul>
      </template>

      <ul v-if="named.length" class="find-list find-names" data-search-names>
        <li v-for="c in named" :key="c.id">
          <button type="button" class="chat-row find-row m3-interactive m3-ring-in" data-sheet="chat" :style="chatTint(c.avatarSrc, c.accent)" :data-search-name="c.id" @click="openChat(c.id)">
            <span class="m3-state motion-state" aria-hidden="true"></span>
            <Avatar class="chat-row__picture" :name="c.title || '?'" :src="c.avatarSrc" :accent="c.accent" :square="square(c)" size="row" />
            <span class="chat-row__text">
              <span class="chat-row__line"><span class="chat-row__name"><Found :pieces="nameIn(c.title)" /></span></span>
              <span class="find-row__text find-row__sub">{{ under(c) }}</span>
            </span>
          </button>
        </li>
      </ul>

      <LoadingIndicator v-if="find.status === 'loading' && !find.hits.length && !named.length" class="find-more" :label="t('shell.attachment.loading')" />
      <div v-else-if="find.status === 'failed'" role="alert"><button type="button" class="find-none m3-interactive m3-ring-in" data-sheet="red" data-search-failed @click="say({}, true)">{{ t("msgSearch.failed") }}</button></div>
      <template v-else-if="find.status === 'done' && !find.hits.length && !named.length">
        <h2 class="find-none" role="status" data-msg-search-none>{{ find.used.kind ? t(`sharedMedia.empty.${find.used.kind}`) : t("msgSearch.none") }}</h2>
        <button v-for="less in find.fewer" :key="JSON.stringify(less.sentence)" type="button" class="find-said m3-interactive m3-ring-in" data-search-fewer @click="open(less.sentence)">
          <span class="m3-state motion-state" aria-hidden="true"></span><SentenceWords :sentence="less.sentence" :chats="chats" /><span class="find-said__count">{{ count(less.count, less.more) }}</span>
        </button>
      </template>

      <template v-if="find.used.kind === 'media'">
        <template v-for="month in months" :key="month.title">
          <h2 class="find-day is-month">{{ month.title }}</h2>
          <ul class="find-photos">
            <li v-for="{ hit, at } in month.hits" :key="hit.id">
              <button type="button" class="find-photo m3-interactive m3-ring-in" :class="{ 'is-read': at === find.at }" :aria-label="`${files.get(hit.id)?.kind === 'video' ? t('shell.attachment.kind.video') : t('shell.attachment.kind.image')}, ${titleOf(hit.conversation)}, ${when(locale, hit.sentAtMs)}`" data-msg-search-hit @click="read(at)">
                <AttachmentBody v-if="files.get(hit.id)" :attachment="files.get(hit.id)!" :own="hit.own" tile inert />
              </button>
            </li>
          </ul>
        </template>
      </template>

      <template v-else-if="phone && find.used.chat && !find.used.kind">
        <template v-for="day in days" :key="day.title">
          <h2 class="find-day">{{ day.title }}</h2>
          <button v-for="{ hit, at } in day.hits" :key="hit.id" type="button" class="find-cut m3-interactive m3-ring-in" :class="{ 'is-own': hit.own, 'is-read': at === find.at }" :data-sheet="hit.own ? 'chat' : 'still'" :style="tintOf(hit.conversation)" data-msg-search-hit @click="read(at)">
            <span class="m3-state motion-state" aria-hidden="true"></span>
            <span v-if="hit.from !== null && square(byId.get(hit.conversation))" class="find-cut__who">{{ who(hit) }}</span>
            <span><Found :pieces="snippet(hit.text, find.used.text)" :tint="hit.own ? undefined : tintOf(hit.conversation)" /></span>
            <time class="find-cut__time" :datetime="new Date(hit.sentAtMs).toISOString()">{{ hour(hit.sentAtMs) }}</time>
          </button>
        </template>
      </template>

      <ul v-else class="find-list">
        <li v-for="(hit, at) in find.hits" :key="hit.id">
          <button type="button" class="chat-row find-row m3-interactive m3-ring-in" :class="{ 'is-active is-read': at === find.at }" :aria-current="at === find.at || undefined" :data-sheet="at === find.at ? 'chat' : undefined" :style="at === find.at ? tintOf(hit.conversation) : undefined" data-msg-search-hit @click="read(at)">
            <span class="m3-state motion-state" aria-hidden="true"></span>
            <template v-if="find.used.kind">
              <span class="find-tile" data-sheet="chat" :style="tintOf(hit.conversation)"><MaterialSymbol class="m3-icon" :icon="KIND_ICONS[find.used.kind]" /></span>
              <span class="chat-row__text">
                <span class="chat-row__line"><span class="chat-row__name">{{ lines(hit).title }}</span><time class="chat-row__time" :datetime="new Date(hit.sentAtMs).toISOString()">{{ when(locale, hit.sentAtMs) }}</time></span>
                <span class="find-row__text find-row__sub">{{ lines(hit).under }}</span>
              </span>
            </template>
            <template v-else>
              <Avatar v-if="find.used.chat && (hit.own || square(byId.get(hit.conversation)))" class="chat-row__picture" v-bind="faceOf(hit)" size="row" />
              <Avatar v-else class="chat-row__picture" :name="titleOf(hit.conversation)" :src="byId.get(hit.conversation)?.avatarSrc ?? ''" :accent="byId.get(hit.conversation)?.accent ?? accentFor(hit.conversation)" :square="square(byId.get(hit.conversation))" size="row" />
              <span class="chat-row__text">
                <span class="chat-row__line"><span class="chat-row__name">{{ find.used.chat ? who(hit) : titleOf(hit.conversation) }}</span><time class="chat-row__time" :datetime="new Date(hit.sentAtMs).toISOString()">{{ when(locale, hit.sentAtMs) }}</time></span>
                <span class="find-row__text"><span><span v-if="!find.used.chat" class="find-row__who">{{ `${t("msgSearch.says", { name: who(hit) })} ` }}</span><Found :pieces="snippet(hit.text, find.used.text)" :tint="at === find.at ? undefined : tintOf(hit.conversation)" /></span></span>
              </span>
            </template>
          </button>
        </li>
      </ul>
      <div v-if="find.more" class="find-more"><Button variant="tonal" data-msg-search-more @click="loadMore">{{ t("msgSearch.more") }}</Button></div>
    </div>
    <div v-if="offer?.row" class="find-offer motion-arrive">
      <button type="button" class="find-piece m3-interactive m3-ring" data-sheet="chat" :style="chatTint(offer.row.avatarSrc, offer.row.accent)" :data-search-offer="offer.chat" @click="choose(offer.chat, offer.text)">
        <span class="m3-state motion-state" aria-hidden="true"></span><Avatar :name="offer.row.title || '?'" :src="offer.row.avatarSrc" :accent="offer.row.accent" :square="square(offer.row)" /><span class="m3-ellipsis">{{ offer.row.title }}</span>
      </button>
    </div>
  </section>
</template>
