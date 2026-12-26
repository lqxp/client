<script setup lang="ts">
/**
 * The rows of "Saved messages": who wrote it, where, when, and the
 * words (or the kind of file). A tap opens the conversation at the message.
 * The core lists them newest first; nothing here reorders them.
 */
import { useI18n } from "@/composables/useI18n";
import { dateFormat } from "@/utils/intl";
import { titleOf, type SavedEntry } from "./saved";

const props = defineProps<{
  entries: readonly SavedEntry[];
  status: "idle" | "loading" | "done" | "failed";
  /** The conversation names, as the chat list has them. */
  titles: ReadonlyMap<string, string>;
  /** The author's name ("You" for ours, the member in a group, "" when unknown). */
  whoOf: (entry: SavedEntry) => string;
}>();
const emit = defineEmits<{ open: [entry: SavedEntry] }>();
const { t, locale } = useI18n();

function where(entry: SavedEntry): string {
  return titleOf(entry, props.titles);
}
function who(entry: SavedEntry): string {
  return props.whoOf(entry);
}
function when(ms: number): string {
  try {
    return dateFormat(locale.value, { day: "numeric", month: "short", year: "numeric" }).format(new Date(ms));
  } catch {
    return "";
  }
}
function text(entry: SavedEntry): string {
  switch (entry.snippet.kind) {
    case "text":
      return entry.snippet.text;
    case "file":
      return t(`saved.file.${entry.snippet.file}`);
    default:
      return t("saved.message");
  }
}
function label(entry: SavedEntry): string {
  return t("saved.open", { name: who(entry) || where(entry) || t("qxp2.unnamed") });
}
</script>

<template>
  <section class="saved-list" :aria-label="t('saved.title')" data-saved-list>
    <p v-if="props.status === 'failed'" class="saved-list__note" role="alert">{{ t("saved.failed") }}</p>
    <p v-else-if="props.status === 'done' && !entries.length" class="saved-list__note" role="status" data-saved-empty>{{ t("saved.empty") }}</p>
    <ul v-if="entries.length" class="saved-list__list">
      <li v-for="entry in entries" :key="entry.id">
        <button type="button" class="saved-list__hit m3-interactive m3-ring-in" data-saved-hit :data-message-id="entry.id" @click="emit('open', entry)">
          <span class="m3-visually-hidden">{{ label(entry) }}</span>
          <span class="saved-list__top">
            <span class="saved-list__where m3-ellipsis">{{ where(entry) || who(entry) }}</span>
            <time class="saved-list__when" :datetime="new Date(entry.sentAtMs).toISOString()">{{ when(entry.sentAtMs) }}</time>
          </span>
          <span class="saved-list__text">
            <template v-if="where(entry) && who(entry)">{{ who(entry) }}: </template>
            {{ text(entry) }}
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style>
@layer components {
  .saved-list {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    padding-block: var(--s-4);
  }

  .saved-list__note {
    margin: 0;
    padding: var(--s-16);
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
    text-align: center;
  }

  .saved-list__list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .saved-list__hit {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    inline-size: 100%;
    padding: var(--s-8) var(--s-16);
    border-radius: var(--r-medium);
    color: var(--c-on-surface);
    font: var(--t-body-medium);
    text-align: start;
  }

  .saved-list__top {
    display: flex;
    align-items: baseline;
    gap: var(--s-8);
  }

  .saved-list__where {
    flex: 1 1 auto;
    font-weight: var(--t-body-medium-weight-emphasized);
  }

  .saved-list__when {
    flex: none;
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }

  .saved-list__text {
    display: -webkit-box;
    overflow: hidden;
    color: var(--c-on-surface-variant);
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }
}
</style>
