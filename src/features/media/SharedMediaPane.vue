<script setup lang="ts">
/**
 * Shared media of a conversation: photos and videos, files, links and
 * voice messages, each in its tab, newest first. The core lists them from
 * the messages kept on this device; files show through the chat's own
 * attachment body (same previews, viewer, download and save). A link is
 * shown as text and leads back to its message: nothing here loads it.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { dateFormat } from "@/utils/intl";
import { attachments } from "@/qxp2/store/attachments";
import { conversations } from "@/qxp2/store/conversations";
import { groups } from "@/qxp2/store/groups";
import { messageView, SELF } from "@/qxp2/store/views";
import type { ConversationId, SharedMediaItem, SharedMediaKind } from "@/qxp2/protocol";
import { accentFor } from "@/features/chat/types";
import AttachmentBody from "@/features/chat/AttachmentBody.vue";
import PortalTabs from "@/features/devportal/PortalTabs.vue";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import LoadingIndicator from "@/ui/m3/LoadingIndicator.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import { chat, link } from "@/ui/icons/symbols";
import { SHARED_MEDIA_KINDS, sharedMediaPage, showInChat } from "./sharedMedia";

const props = defineProps<{ conversation: ConversationId }>();
const emit = defineEmits<{ /** A message is about to show in the chat. */ jump: [] }>();
function show(id: string): void {
  emit("jump");
  void showInChat(id);
}

const { t, locale } = useI18n();

const tab = ref<SharedMediaKind>("media");
const tabs = computed(() => SHARED_MEDIA_KINDS.map((id) => ({ id, label: t(`sharedMedia.tab.${id}`) })));
const items = ref<SharedMediaItem[]>([]);
const next = ref<SharedMediaItem["message"]["id"] | null>(null);
const loaded = ref(false);
/** Answers of an earlier tab or conversation are dropped. */
let asked = 0;

async function load(older: boolean): Promise<void> {
  const { conversation } = props;
  const mine = (asked += 1);
  try {
    const page = await sharedMediaPage(conversation, tab.value, older ? next.value : null);
    if (mine !== asked) return;
    items.value = older ? [...items.value, ...page.items] : page.items;
    next.value = page.next ?? null;
  } catch {
    // The page's start left the conversation meanwhile, or the vault locked: show what the newest page has, or nothing.
    if (mine !== asked) return;
    if (older) return void load(false);
    items.value = [];
    next.value = null;
  }
  loaded.value = true;
}

watch([() => props.conversation, tab], () => {
  items.value = [];
  next.value = null;
  loaded.value = false;
  void load(false);
}, { immediate: true });
// A message deleted, expired or arrived while the page is open: the list follows.
watch(
  () => conversations.activeMessages.value.map((m) => `${m.id}${m.body.kind}`).join(),
  () => void (loaded.value && load(false))
);

const rows = computed(() => {
  const id = props.conversation;
  const contact = conversations.activeContact.value;
  const now = Date.now();
  const when = dateFormat(locale.value, { dateStyle: "medium" });
  return items.value.map((item) => {
    const view = messageView(
      item.message,
      (key) => ({ id: key, displayName: contact?.displayName || (groups.nameOf(id, key) ?? ""), avatarSrc: "", accent: accentFor(key) }),
      SELF,
      now,
      attachments.lookup
    );
    const who = view.own ? t("sharedMedia.you") : view.author.displayName;
    const date = when.format(view.sentAtMs);
    return { id: view.id, own: view.own, attachment: view.body.kind === "attachment" ? view.body.attachment : null, links: item.links, by: who ? t("sharedMedia.by", { name: who, date }) : date };
  });
});

function act(run: () => Promise<void>): void {
  // A refused transfer shows in the part's own state.
  run().catch(() => undefined);
}
</script>

<template>
  <div class="shared-media" data-shared-media>
    <PortalTabs v-model="tab" :tabs="tabs" :label="t('sharedMedia.title')">
      <p v-if="loaded && !rows.length" class="shared-media__none" role="status" data-shared-media-empty>{{ t(`sharedMedia.empty.${tab}`) }}</p>
      <LoadingIndicator v-else-if="!loaded" class="shared-media__loading" :label="t('shell.attachment.loading')" />
      <ul v-else-if="tab === 'media'" class="shared-media__grid" data-shared-media-list>
        <li v-for="row in rows" :key="row.id" class="shared-media__cell" :data-shared-media-item="row.id">
          <AttachmentBody
            v-if="row.attachment"
            :attachment="row.attachment"
            :own="row.own"
            tile
            @download="(part) => act(() => attachments.fetch(row.id, part))"
            @cancel="act(() => attachments.cancel(row.id))"
            @save="act(() => attachments.save(row.id, row.attachment?.name ?? t('shell.attachment.kind.file')))"
          />
          <span class="shared-media__by">
            <span class="shared-media__who">{{ row.by }}</span>
            <IconButton :icon="chat" :label="t('sharedMedia.showInChat')" size="xs" data-shared-media-jump @click="show(row.id)" />
          </span>
        </li>
      </ul>
      <template v-else-if="tab === 'links'">
        <p class="shared-media__note">{{ t("sharedMedia.linksNote") }}</p>
        <List :label="t('sharedMedia.tab.links')" data-shared-media-list>
          <template v-for="row in rows" :key="row.id">
            <ListItem
              v-for="url in row.links"
              :key="url"
              :headline="url"
              :supporting="row.by"
              :icon="link"
              interactive
              :data-shared-media-item="row.id"
              data-shared-media-link
              @click="show(row.id)"
            />
          </template>
        </List>
      </template>
      <ul v-else class="shared-media__rows" data-shared-media-list>
        <li v-for="row in rows" :key="row.id" class="shared-media__row" :data-shared-media-item="row.id">
          <AttachmentBody
            v-if="row.attachment"
            :attachment="row.attachment"
            :own="row.own"
            @download="(part) => act(() => attachments.fetch(row.id, part))"
            @cancel="act(() => attachments.cancel(row.id))"
            @save="act(() => attachments.save(row.id, row.attachment?.name ?? t('shell.attachment.kind.file')))"
          />
          <span class="shared-media__by">
            <span class="m3-ellipsis">{{ row.by }}</span>
            <IconButton :icon="chat" :label="t('sharedMedia.showInChat')" size="xs" data-shared-media-jump @click="show(row.id)" />
          </span>
        </li>
      </ul>
      <Button v-if="next" class="shared-media__older" variant="tonal" data-shared-media-older @click="load(true)">{{ t("sharedMedia.older") }}</Button>
    </PortalTabs>
  </div>
</template>

<style>
@layer components {
  .shared-media {
    display: flex;
    flex-direction: column;
    gap: var(--s-16);
    min-block-size: 50dvh;
    color: var(--c-on-surface);
  }

  .shared-media .portal-tabs__panel {
    display: flex;
    flex-direction: column;
    gap: var(--s-16);
    padding-block-start: var(--s-16);
  }

  .shared-media__grid,
  .shared-media__rows {
    display: grid;
    gap: var(--s-12);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .shared-media__grid {
    --chat-media: 100%;

    grid-template-columns: repeat(auto-fill, minmax(calc(var(--s-40) * 3), 1fr));
  }

  .shared-media__cell,
  .shared-media__row {
    --_fg: var(--c-primary);
    --_bg: var(--c-on-primary);

    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }

  .shared-media__cell .att-image,
  .shared-media__cell .att-placeholder {
    inline-size: 100%;
    block-size: auto;
    aspect-ratio: 1;
    object-fit: cover;
  }

  .shared-media__by {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-8);
    color: var(--c-on-surface-variant);
    font: var(--t-label-medium);
  }

  .shared-media__who {
    display: -webkit-box;
    min-inline-size: 0;
    overflow: hidden;
    overflow-wrap: anywhere;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .shared-media__none {
    margin: auto;
    padding: var(--s-24);
    font: var(--sheet-bold) calc(20 * var(--t)) / var(--sheet-line-tight) var(--font);
    text-align: center;
  }

  .shared-media__note {
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }

  .shared-media__loading {
    align-self: center;
  }

  .shared-media__older {
    align-self: center;
  }
}
</style>
