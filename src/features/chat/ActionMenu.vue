<script setup lang="ts">
/**
 * One list of actions, two forms: a menu below the positioned parent from
 * medium windows, an action sheet on phones, and with `sheet` everywhere.
 * An entry with children opens them in place, as the Mute durations do. On a
 * computer the sheet is still a menu: the focus starts on its first entry and
 * the arrows move it. `reactions`: a message's sheet (S/message-menu): the
 * quick reactions in a row, then Reply alone, then the rest two by two.
 */
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import Menu from "@/ui/m3/Menu.vue";
import MenuItem from "@/ui/m3/MenuItem.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import { nextMenuIndex } from "@/ui/m3/menuKeys";
import { COMPACT_WINDOW } from "@/ui/m3/sheetStops";
import EmojiSlot from "@/features/chat/EmojiSlot.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { useI18n } from "@/composables/useI18n";
import type { MenuAction } from "@/features/chat/types";

const props = defineProps<{ actions: readonly MenuAction[]; label: string; sheet?: boolean; reactions?: readonly string[] }>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ select: [id: string]; react: [emoji: string] }>();
const { t } = useI18n();

const parent = ref<MenuAction | null>(null);
const shown = computed(() => parent.value?.children ?? props.actions);
const compact = ref(false);
let drilling = false;

watch(open, (now) => {
  if (now) compact.value = typeof matchMedia === "function" && matchMedia(COMPACT_WINDOW).matches;
  else if (!drilling) parent.value = null;
});

const list = useTemplateRef<InstanceType<typeof List> | HTMLElement>("list");
const rest = computed(() => shown.value.filter((a) => a.id !== "react" && a.id !== "reply"));
const named = (id: string) => (parent.value ? undefined : shown.value.find((a) => a.id === id));
const reactEntry = computed(() => named("react"));
const replyEntry = computed(() => named("reply"));
function react(emoji: string): void {
  open.value = false;
  emit("react", emoji);
}
const entries = (): HTMLElement[] => {
  const root: unknown = list.value instanceof HTMLElement ? list.value : list.value?.$el;
  return root instanceof HTMLElement ? [...root.querySelectorAll<HTMLElement>("[role=menuitem]")] : [];
};
watch([open, parent], async ([now]) => {
  if (!now || compact.value || !props.sheet) return;
  // The sheet draws itself, then takes the focus; ours comes after.
  await nextTick();
  await nextTick();
  entries()[0]?.focus({ preventScroll: true });
});
function onKey(event: KeyboardEvent): void {
  const items = entries();
  const next = nextMenuIndex(event.key, items.findIndex((el) => el === document.activeElement), items.length);
  if (next === null) return;
  event.preventDefault();
  items[next]?.focus();
}

function choose(action: MenuAction): void {
  if (action.children?.length) {
    // The menu closes itself on a click; it opens again on the children.
    drilling = true;
    parent.value = action;
    void nextTick(() => {
      open.value = true;
      drilling = false;
    });
    return;
  }
  open.value = false;
  emit("select", action.id);
}
</script>

<template>
  <Sheet v-if="compact || props.sheet" :open="open" :title="parent?.label ?? props.label" @close="open = false">
    <div v-if="props.reactions" ref="list" class="message-menu" :role="compact ? 'group' : 'menu'" :aria-label="parent?.label ?? props.label" @keydown="!compact && onKey($event)">
      <div v-if="reactEntry" class="message-menu__row">
        <button v-for="emoji in props.reactions" :key="emoji" type="button" class="message-menu__reaction m3-interactive" :role="compact ? undefined : 'menuitem'" :aria-label="t('shell.message.reactWith', { emoji })" @click="react(emoji)"><EmojiSlot :emoji="emoji" /></button>
        <button type="button" class="message-menu__reaction m3-interactive" :role="compact ? undefined : 'menuitem'" :aria-label="reactEntry.label" @click="choose(reactEntry)"><MaterialSymbol v-if="reactEntry.icon" class="m3-icon" :icon="reactEntry.icon" /></button>
      </div>
      <button v-if="replyEntry" type="button" class="message-menu__main m3-interactive" :role="compact ? undefined : 'menuitem'" @click="choose(replyEntry)"><MaterialSymbol v-if="replyEntry.icon" class="m3-icon" :icon="replyEntry.icon" />{{ replyEntry.label }}</button>
      <div class="message-menu__rest">
        <button v-for="action in rest" :key="action.id" type="button" :class="['message-menu__item m3-interactive', { 'is-danger': action.danger }]" :role="compact ? undefined : 'menuitem'" @click="choose(action)"><MaterialSymbol v-if="action.icon" class="m3-icon" :icon="action.icon" /><span>{{ action.label }}</span></button>
      </div>
    </div>
    <List v-else ref="list" :label="parent?.label ?? props.label" :role="compact ? undefined : 'menu'" @keydown="!compact && onKey($event)">
      <ListItem
        v-for="action in shown"
        :key="action.id"
        :class="{ 'action-menu__separated': action.separated }"
        :headline="action.label"
        :icon="action.icon"
        :tone="action.danger ? 'error' : 'secondary'"
        :chevron="Boolean(action.children?.length)"
        :menu="!compact"
        interactive
        @click="choose(action)"
      />
    </List>
  </Sheet>
  <Menu v-else v-model:open="open" :label="parent?.label ?? props.label">
    <template v-for="action in shown" :key="action.id">
      <hr v-if="action.separated" class="action-menu__divider" />
      <MenuItem :icon="action.icon" :class="{ 'action-menu__danger': action.danger }" @select="choose(action)">{{ action.label }}</MenuItem>
    </template>
  </Menu>
</template>

<style>
@layer components {
  .message-menu {
    display: flex;
    flex-direction: column;
    gap: calc(8 * var(--u));
    font-family: var(--font);
  }

  .message-menu__row,
  .message-menu__rest {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: 2px;
    overflow: hidden;
    border-radius: calc(20 * var(--u));
  }

  .message-menu__rest {
    grid-auto-flow: row;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
  }

  .message-menu button {
    display: flex;
    align-items: center;
    min-inline-size: 0;
    min-block-size: calc(54 * var(--u));
    padding: calc(4 * var(--u)) calc(14 * var(--u));
    border: 0;
    border-radius: calc(12 * var(--u));
    background-color: var(--c-surface-container-highest);
    color: var(--c-on-surface);
    font: 600 calc(15 * var(--t)) / 1.25 var(--font);
    text-align: start;
    cursor: pointer;
    gap: calc(12 * var(--u));
  }

  .message-menu button:focus-visible {
    outline: var(--focus-width) solid var(--c-on-surface);
    outline-offset: -5px;
  }

  .message-menu .message-menu__reaction {
    justify-content: center;
    min-block-size: calc(56 * var(--u));
    padding-inline: 0;
    font-size: calc(26 * var(--u));
  }

  .message-menu .message-menu__main {
    justify-content: center;
    min-block-size: calc(56 * var(--u));
    border-radius: calc(20 * var(--u));
    background-color: var(--sheet-ink);
    color: var(--sheet-on-ink);
    font-size: calc(17 * var(--t));
    font-weight: 700;
  }

  .message-menu .message-menu__main:focus-visible {
    outline-color: var(--sheet-on-ink);
  }

  .message-menu .is-danger {
    color: var(--c-error);
  }

  /* The last one alone on its line takes the whole of it. */
  @media (width >= 380px) {
    .message-menu__item:last-child:nth-child(odd) {
      grid-column: 1 / -1;
    }
  }

  .action-menu__divider {
    inline-size: 100%;
    margin: var(--s-4) 0;
    border: 0;
    border-block-start: 1px solid var(--c-outline-variant);
  }

  .action-menu__separated {
    margin-block-start: var(--s-8);
  }

  .action-menu__danger,
  .action-menu__danger .m3-icon {
    color: var(--c-error);
  }
}
</style>
