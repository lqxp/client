<script setup lang="ts">
/**
 * The page of someone, from Calls or from People: call, video, message, and the
 * calls with them. A call touched opens in place: how long it lasted, and
 * its deletion, which asks nothing (it only leaves this device's list).
 */
import { computed, onMounted, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { dateFormat } from "@/utils/intl";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import { arrowBack, call, chat, deleteSymbol, videocam, warning } from "@/ui/icons/symbols";
import type { CallLogEntry, ConversationId } from "@/qxp2/protocol";
import { calls } from "@/features/calls/callStore";
import { formatCallDuration } from "@/features/calls/callView";
import { callHistory } from "./store";
import { callDay, describeCall, visible } from "./callLog";
import { CALL_ICONS, callerOf } from "./caller";

const props = defineProps<{ conversation: ConversationId }>();
const emit = defineEmits<{ back: []; message: [] }>();
const { t, locale } = useI18n();
onMounted(() => void callHistory.follow());

const caller = computed(() => callerOf(props.conversation));
const name = computed(() => caller.value.name || t("callLog.unknown"));
const time = computed(() => dateFormat(locale.value, { hour: "2-digit", minute: "2-digit" }));
const rows = computed(() =>
  visible(callHistory.state.list, Date.now())
    .filter((e) => e.conversation === props.conversation)
    .map((entry) => {
      const { kind, labelKey, outcomeKey, durationMs } = describeCall(entry);
      return { entry, kind, words: t(outcomeKey ?? labelKey), day: callDay(entry.startedMs, Date.now(), locale.value), time: time.value.format(entry.startedMs), duration: durationMs === null ? "" : formatCallDuration(durationMs) };
    })
);

const open = ref<string | null>(null);
const busy = ref(false);
async function remove(e: CallLogEntry): Promise<void> {
  busy.value = true;
  try {
    await callHistory.remove(e.id);
    open.value = null;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="caller" data-caller>
    <IconButton class="caller__back" :icon="arrowBack" :label="t('shell.back')" data-caller-back @click="emit('back')" />
    <header class="caller__head">
      <Avatar class="caller__face" :name="name" :src="caller.src" :accent="caller.accent" :square="caller.group" />
      <h1 class="caller__name" :class="{ 'is-long': name.length > 18 }">{{ name }}<MaterialSymbol v-if="caller.alarm" class="m3-icon caller__alarm" :icon="warning" :label="t(caller.alarm)" /></h1>
      <div class="caller__acts">
        <button v-if="caller.callable" type="button" class="caller__act is-main m3-interactive m3-ring" data-caller-voice @click="calls.request(props.conversation, false)">
          <span class="m3-state motion-state" aria-hidden="true"></span><MaterialSymbol class="m3-icon" :icon="call" /><span class="caller__word">{{ t("callLog.voiceCall") }}</span>
        </button>
        <button v-if="caller.callable" type="button" class="caller__act m3-interactive m3-ring" data-caller-video @click="calls.request(props.conversation, true)">
          <span class="m3-state motion-state" aria-hidden="true"></span><MaterialSymbol class="m3-icon" :icon="videocam" /><span class="caller__word">{{ t("callLog.videoCall") }}</span>
        </button>
        <button v-if="caller.known" type="button" class="caller__act m3-interactive m3-ring" :class="{ 'is-main': !caller.callable }" data-caller-message @click="emit('message')">
          <span class="m3-state motion-state" aria-hidden="true"></span><MaterialSymbol class="m3-icon" :icon="chat" /><span class="caller__word">{{ t("callLog.message") }}</span>
        </button>
      </div>
    </header>
    <ul v-if="rows.length" class="caller__calls" :aria-label="t('shell.nav.calls')">
      <li v-for="row in rows" :key="row.entry.id" class="caller__call" :class="{ 'is-open': open === row.entry.id, 'is-missed': row.entry.missed }" :data-call-with="row.kind">
        <button type="button" class="caller__line m3-interactive m3-ring-in" :aria-expanded="open === row.entry.id" @click="open = open === row.entry.id ? null : row.entry.id">
          <span class="m3-state motion-state" aria-hidden="true"></span>
          <MaterialSymbol class="m3-icon" :icon="CALL_ICONS[row.kind]" />
          <span class="caller__kind">{{ row.words }}</span>
          <span class="caller__when"><span>{{ row.day }}</span> <time>{{ row.time }}</time></span>
        </button>
        <template v-if="open === row.entry.id">
          <p v-if="row.duration" class="caller__more" data-call-duration>{{ row.duration }}</p>
          <p v-if="row.entry.expiresMs !== undefined" class="caller__more">{{ t("callLog.disappears", { time: time.format(row.entry.expiresMs) }) }}</p>
          <button type="button" class="caller__line m3-interactive m3-ring-in" :disabled="busy" data-call-delete @click="remove(row.entry)">
            <span class="m3-state motion-state" aria-hidden="true"></span>
            <MaterialSymbol class="m3-icon" :icon="deleteSymbol" />
            <span class="caller__kind">{{ t("callLog.delete") }}</span>
          </button>
        </template>
      </li>
    </ul>
  </div>
</template>

<style>
@layer components {
  .caller {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: calc(12 * var(--u));
    min-block-size: 0;
    padding: calc(8 * var(--u)) calc(12 * var(--u)) max(calc(12 * var(--u)), env(safe-area-inset-bottom));
    overflow: hidden auto;
    container-type: inline-size;
    --_pick: color-mix(in srgb, var(--_ink) 12%, var(--_strong));
  }

  .caller__back {
    flex: none;
    align-self: flex-start;
    --_fg: currentcolor;
    color: inherit;
  }

  .caller__head {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    gap: calc(12 * var(--u));
  }

  .caller__face.avatar {
    --_size: 150px;
    --_type: 52px;
  }

  .caller__face:not(.avatar--image) {
    --_bg: color-mix(in srgb, var(--_ink) 9%, var(--_f));
    --_fg: var(--_ink);
  }

  .caller__face.is-square {
    border-radius: var(--group-corner);
  }

  .caller__name {
    max-inline-size: 100%;
    margin: 0;
    font-size: calc(30 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
    overflow-wrap: anywhere;
    text-align: center;
  }

  .caller__name.is-long {
    font-size: calc(24 * var(--t));
  }

  .caller__alarm {
    --_icon: 0.8em;

    margin-inline-start: calc(8 * var(--u));
  }

  .caller__acts {
    display: flex;
    gap: calc(8 * var(--u));
    inline-size: 100%;
  }

  .caller__act {
    position: relative;
    display: flex;
    flex: 1 1 0;
    align-items: center;
    justify-content: center;
    gap: calc(8 * var(--u));
    min-block-size: 60px;
    padding: calc(8 * var(--u)) calc(16 * var(--u));
    border: 0;
    border-radius: calc(20 * var(--u));
    background-color: var(--_strong);
    color: inherit;
    font-family: inherit;
    font-size: calc(16 * var(--t));
    font-weight: var(--sheet-firm);
    --_icon: 24px;
  }

  .caller__act.is-main {
    background-color: var(--_ink);
    color: var(--_f);
  }

  /* A phone shows the icons alone; the words stay for who listens. */
  .caller__word {
    position: absolute;
    overflow: hidden;
    inline-size: 1px;
    block-size: 1px;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .caller__calls {
    flex: 1 0 auto;
    margin: 0;
    padding: calc(4 * var(--u));
    border-radius: calc(24 * var(--u));
    background-color: var(--_strong);
    list-style: none;
  }

  .caller__call {
    border-radius: calc(20 * var(--u));
  }

  .caller__call.is-open {
    background-color: var(--_pick);
  }

  .caller__line {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: calc(16 * var(--u));
    inline-size: 100%;
    min-block-size: 50px;
    padding: calc(8 * var(--u)) calc(16 * var(--u));
    border: 0;
    border-radius: inherit;
    background: none;
    color: inherit;
    font-family: inherit;
    text-align: start;
    --_icon: calc(20 * var(--t));
  }

  .caller__kind {
    flex: 1 1 0;
    min-inline-size: min-content;
    font-size: calc(16 * var(--t));
    font-weight: var(--place-label);
    line-height: var(--sheet-line);
  }

  .is-missed > :first-child .caller__kind {
    font-weight: var(--sheet-bold);
  }

  .caller__when {
    display: flex;
    gap: calc(12 * var(--u));
    color: var(--_quiet);
    font-size: calc(14 * var(--t));
    font-variant-numeric: tabular-nums;
    font-weight: var(--place-label);
  }

  .caller__more {
    margin: 0;
    padding: 0 calc(16 * var(--u)) calc(8 * var(--u)) calc(32 * var(--u) + 20 * var(--t));
    font-size: calc(14 * var(--t));
    font-weight: var(--sheet-plain);
    line-height: var(--sheet-line);
  }

  /* Large text or a short window: a smaller face, so the calls are in sight. */
  @container (width < 19rem) {
    .caller__face.avatar {
      --_size: 92px;
      --_type: 32px;
    }

    .caller__when {
      flex-basis: 100%;
      padding-inline-start: calc(16 * var(--u) + 20 * var(--t));
    }
  }

  @media (height < 600px) {
    .caller__face.avatar {
      --_size: 92px;
      --_type: 32px;
    }
  }

  @media (width >= 840px) {
    .caller {
      gap: calc(26 * var(--u));
      padding: calc(38 * var(--u)) calc(20 * var(--u)) calc(20 * var(--u));
    }

    .caller__back {
      display: none;
    }

    .caller__head {
      display: grid;
      grid-template: "face name" 1fr "face acts" 1fr / auto minmax(0, 1fr);
      gap: calc(16 * var(--u)) calc(32 * var(--u));
      align-items: start;
      padding-inline: calc(20 * var(--u));
    }

    .caller__face {
      grid-area: face;
    }

    .caller__name {
      grid-area: name;
      align-self: end;
      font-size: calc(40 * var(--t));
      line-height: var(--sheet-line-tight);
      text-align: start;
    }

    .caller__name.is-long {
      font-size: calc(30 * var(--t));
    }

    .caller__acts {
      flex-wrap: wrap;
      grid-area: acts;
    }

    .caller__act {
      flex: none;
      min-block-size: 52px;
      padding-inline: calc(20 * var(--u));
      border-radius: calc(26 * var(--u));
      --_icon: 22px;
    }

    .caller__word {
      position: static;
      inline-size: auto;
      block-size: auto;
      clip-path: none;
      white-space: normal;
    }

    .caller__line {
      min-block-size: 64px;
    }
  }

  @media (width >= 840px) and (height >= 600px) {
    .caller__face.avatar {
      --_size: 180px;
      --_type: 64px;
    }
  }
}
</style>
