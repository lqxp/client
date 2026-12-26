<script setup lang="ts">
/**
 * The blocks of a profile, one sheet laid over the other, in the tones of its
 * owner's colour. On our own page a sheet can be moved (drag it, or the
 * arrows), removed, and put back.
 */
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef } from "vue";
import { useI18n } from "@/composables/useI18n";
import BadgeList from "@/ui/BadgeList.vue";
import BadgeIcon from "@/ui/BadgeIcon.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add, arrowDownward, arrowUpward, close, link as linkIcon } from "@/ui/icons/symbols";
import { BLOCK_IDS, hasData, moved, shownBlocks, type BlockId, type ProfileBlocks } from "./blocks";
import { safeProfileUrl, siteOf } from "./types";
import VoiceBlock from "./VoiceBlock.vue";
import { tones } from "./tones";
import { useHue } from "./useHue";

const props = withDefaults(defineProps<{ blocks: ProfileBlocks; own?: boolean; keep?: readonly BlockId[]; arrange?: boolean; colour?: string; head?: boolean }>(), { own: false, keep: () => [], arrange: false, colour: "", head: false });
const emit = defineEmits<{ order: [ids: BlockId[]]; voice: [action: "record" | "stop" | "play" | "pause"] }>();
defineSlots<{ head?(): unknown; links?(): unknown }>();
const { t } = useI18n();

const ids = computed(() => shownBlocks(props.blocks, props.keep));
const rows = computed<("status" | BlockId)[]>(() => (props.head ? ["status", ...ids.value] : ids.value));
const offered = computed(() => (props.own && props.arrange ? BLOCK_IDS.filter((id) => !ids.value.includes(id) && (hasData(props.blocks, id) || (id === "links" || id === "voice") && props.blocks[id] !== undefined)) : []));

const root = useTemplateRef<HTMLElement>("root");
const open = ref(new Set<BlockId>());
const picked = ref<BlockId | null>(null);
const adding = ref(false);
const arranged = ref(false);
/** A short pile shows everything; a longer one opens sheet by sheet. */
const unfolded = (id: BlockId) => ids.value.length <= 2 || open.value.has(id) || picked.value === id;

function press(id: BlockId): void {
  arranged.value = false;
  if (dragged) return;
  if (props.own && props.arrange) picked.value = picked.value === id ? null : id;
  else if (!open.value.delete(id)) open.value.add(id);
}

function order(next: BlockId[]): void {
  arranged.value = true;
  emit("order", next);
}

async function move(id: BlockId, by: number): Promise<void> {
  if (!props.own || !props.arrange) return;
  const focused = document.activeElement as HTMLElement | null;
  order(moved(ids.value, id, ids.value.indexOf(id) + by));
  await nextTick();
  focused?.focus();
}

function put(id: BlockId): void {
  adding.value = false;
  arranged.value = false;
  emit("order", [...ids.value, id]);
}

function remove(id: BlockId): void {
  arranged.value = false;
  picked.value = null;
  emit("order", ids.value.filter((other) => other !== id));
}

/* Drag: the picked sheet's header follows the finger or the mouse. */
let dragged = false;
let from = 0;
function drag(event: PointerEvent): void {
  const id = picked.value;
  if (!id || Math.abs(event.clientY - from) < 8 && !dragged) return;
  dragged = true;
  const others = [...(root.value?.querySelectorAll<HTMLElement>("[data-block]") ?? [])].filter((el) => el.dataset["block"] !== id);
  const to = others.filter((el) => el.offsetTop + el.offsetHeight / 2 < event.clientY - (root.value?.getBoundingClientRect().top ?? 0)).length;
  if (ids.value.indexOf(id) !== to) order(moved(ids.value, id, to));
}
function drop(): void {
  window.removeEventListener("pointermove", drag);
  window.removeEventListener("pointerup", drop);
  window.removeEventListener("pointercancel", drop);
  setTimeout(() => (dragged = false));
}
function grab(id: BlockId, event: PointerEvent): void {
  if (picked.value !== id || !props.arrange) return;
  from = event.clientY;
  window.addEventListener("pointermove", drag);
  window.addEventListener("pointerup", drop);
  window.addEventListener("pointercancel", drop);
}

/* The colours follow the profile's colour and the theme. */
const { hue, theme } = useHue(root, () => props.colour);
onBeforeUnmount(drop);

const sheets = computed(() => tones(hue.value, theme.value, rows.value.length));
function paint(i: number): Record<string, string> {
  const sheet = sheets.value[i];
  return sheet ? { "--_sheet": sheet.fill, "--_sheet-ink": sheet.ink, zIndex: String(i) } : {};
}
const value = (id: BlockId) => {
  if (id === "localTime") return props.blocks.localTime ?? "";
  if (id === "voice") return props.blocks.voice && props.blocks.voice.state !== "empty" ? `0:${String(Math.floor(props.blocks.voice.seconds)).padStart(2, "0")}` : "";
  if (id === "links") return props.blocks.links.length ? String(props.blocks.links.length) : "";
  return id === "commands" ? String(props.blocks.commands?.length ?? 0) : "";
};
const links = computed(() => props.blocks.links.map((link) => ({ label: link.label, url: link.url, safe: safeProfileUrl(link.url), site: siteOf(link.url) })));
</script>

<template>
  <div ref="root" class="profile-pile" :class="{ 'motion-pile-arranged': arranged }" data-profile-blocks>
    <TransitionGroup name="motion-pile">
      <section v-for="(id, i) in rows" :key="id" class="profile-pile__sheet" :class="{ 'is-picked': picked === id, 'has-line': sheets[i]?.line, 'motion-unroll': id === 'status' }" :style="paint(i)" :data-block="id">
        <slot v-if="id === 'status'" name="head"></slot>
        <template v-else>
          <div class="profile-pile__head">
            <button type="button" class="profile-pile__title" :class="{ 'is-held': picked === id }" :aria-expanded="unfolded(id)" :disabled="!(own && arrange) && ids.length <= 2" data-block-title @click="press(id)" @pointerdown="grab(id, $event)" @keydown.up.prevent="move(id, -1)" @keydown.down.prevent="move(id, 1)">
              <span class="profile-pile__name">{{ t(`profileBlocks.${id}`) }}</span>
              <span v-if="picked !== id && !unfolded(id)" class="profile-pile__glance">
                <template v-if="id === 'badges'"><BadgeIcon v-for="badge in blocks.badges.slice(0, 4)" :key="badge" :badge="badge" small /></template>
                <template v-else>{{ value(id) }}</template>
              </span>
            </button>
            <span v-if="picked === id" class="profile-pile__tools">
              <IconButton variant="standard" size="s" :icon="arrowUpward" :label="t('profileBlocks.up')" :disabled="ids.indexOf(id) === 0" data-block-up @click="move(id, -1)" />
              <IconButton variant="standard" size="s" :icon="arrowDownward" :label="t('profileBlocks.down')" :disabled="ids.indexOf(id) === ids.length - 1" data-block-down @click="move(id, 1)" />
              <IconButton variant="standard" size="s" :icon="close" :label="t('profileBlocks.remove')" data-block-remove @click="remove(id)" />
            </span>
          </div>
          <div v-if="unfolded(id)" class="profile-pile__body">
            <template v-if="id === 'links'">
              <slot name="links">
                <!-- The real site stands under a chosen name; nothing is fetched or previewed. -->
                <p v-for="link in links" :key="link.url" class="profile-card__link pf__row" data-profile-link>
                  <MaterialSymbol class="m3-icon" :icon="linkIcon" />
                  <span class="profile-pile__link">
                    <a v-if="link.safe" :href="link.safe" target="_blank" rel="noopener noreferrer nofollow">{{ link.label || link.url }}</a>
                    <span v-else>{{ link.label || link.url }}</span>
                    <small v-if="link.label && link.site" dir="ltr">{{ link.site }}</small>
                  </span>
                </p>
              </slot>
            </template>
            <VoiceBlock v-else-if="id === 'voice' && blocks.voice" :voice="blocks.voice" :own="own === true" @act="emit('voice', $event)" />
            <BadgeList v-else-if="id === 'badges'" :badges="blocks.badges" :label="t('profileBlocks.badges')" />
            <dl v-else-if="id === 'commands'" class="settings-block__facts">
              <template v-for="command in blocks.commands ?? []" :key="command.name">
                <dt>/{{ command.name }}</dt>
                <dd>{{ command.description }}</dd>
              </template>
            </dl>
            <p v-else class="profile-pile__value">{{ value(id) }}</p>
          </div>
        </template>
      </section>
    </TransitionGroup>
    <section v-if="offered.length" class="profile-pile__sheet profile-pile__add" :style="{ zIndex: rows.length }">
      <button type="button" class="profile-pile__title" :aria-expanded="adding" data-block-add @click="adding = !adding"><MaterialSymbol class="m3-icon" :icon="add" /><span class="profile-pile__name">{{ t("profileBlocks.add") }}</span></button>
      <div v-if="adding" class="profile-pile__choices">
        <button v-for="id in offered" :key="id" type="button" class="profile-pile__choice m3-interactive" :data-block-choice="id" @click="put(id)">{{ t(`profileBlocks.${id}`) }}</button>
      </div>
    </section>
  </div>
</template>

<style>
@layer components {
  /* Full width: the pile is wider than the text above it. */
  .profile-pile {
    position: relative;
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    margin-inline: calc(-1 * var(--_edge, 0px));
    overflow: clip;
    color: var(--_hue);
  }

  .profile-pile__sheet {
    position: relative;
    box-sizing: border-box;
    inline-size: 100%;
    padding: 0 var(--s-20) var(--s-24);
    border-block-start: 1.5px solid transparent;
    border-radius: var(--r-extra-large) var(--r-extra-large) 0 0;
    background-color: var(--_sheet);
    color: var(--_sheet-ink);
    overflow-wrap: anywhere;
  }

  .profile-pile__sheet + .profile-pile__sheet {
    margin-block-start: calc(-1 * var(--s-24));
  }

  .profile-pile__sheet:last-child {
    padding-block-end: 0;
  }

  .profile-pile__sheet.has-line {
    border-block-start-color: color-mix(in srgb, var(--_sheet-ink) 26%, transparent);
  }

  .profile-pile__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
  }

  .profile-pile__title {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-12);
    min-inline-size: 0;
    min-block-size: var(--s-64);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: var(--t-title-medium);
    text-align: start;
    cursor: pointer;
    --_icon: var(--s-20);
  }

  .profile-pile__title:disabled {
    cursor: default;
  }

  /* Held by the finger, the page must not scroll under it. */
  .profile-pile__title.is-held {
    cursor: grab;
    touch-action: none;
  }

  /* Initials follow their circle, not the text size. */
  .profile-pile .avatar {
    --_type: calc(var(--_size) * 0.36);
  }

  .profile-pile__glance {
    display: inline-flex;
    align-items: center;
    gap: var(--s-4);
    font: var(--t-body-medium);
  }

  .profile-pile__tools {
    display: flex;
    margin-inline-start: auto;
  }

  .profile-pile__sheet .m3-icon-button {
    --_fg: var(--_sheet-ink);
  }

  .profile-pile__body {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    padding-block-end: var(--s-12);
  }

  .profile-pile__link {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }

  .profile-pile__link a {
    color: inherit;
  }

  .profile-pile__value {
    margin: 0;
    font: var(--t-headline-medium);
  }

  .profile-pile__choices {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-8);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .profile-pile__add {
    --_sheet: var(--c-surface-container-high);
    --_sheet-ink: var(--c-on-surface);
  }

  .profile-pile__add .profile-pile__title {
    justify-content: flex-start;
    inline-size: 100%;
  }

  .profile-pile__choices {
    padding-block-end: var(--s-24);
  }

  .profile-pile__choice {
    min-block-size: var(--target-min);
    padding: 0 var(--s-16);
    border: 1px solid currentColor;
    border-radius: var(--r-full);
    background: none;
    color: inherit;
    font: var(--t-label-large);
    cursor: pointer;
  }
}
</style>
