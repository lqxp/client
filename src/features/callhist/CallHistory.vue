<script setup lang="ts">
/**
 * The Calls destination: this device's call history, newest first, by
 * day. A row opens the page of the person (CallerPage.vue); on a phone its
 * trailing button calls back the same way (voice or video). The bin empties
 * the history after a question. Nothing here leaves the device.
 */
import { computed, onMounted, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { dateFormat } from "@/utils/intl";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import { call, deleteSymbol, videocam, warning } from "@/ui/icons/symbols";
import { chatTint } from "@/ui/chatTint";
import type { CallLogEntry } from "@/qxp2/protocol";
import { calls } from "@/features/calls/callStore";
import { callHistory } from "./store";
import { byDay, callDay, describeCall, visible } from "./callLog";
import { CALL_ICONS, callerOf } from "./caller";
import "./callLog.css";

const props = defineProps<{ active?: string | null }>();
const emit = defineEmits<{ start: []; open: [entry: CallLogEntry] }>();
const { t, locale } = useI18n();
onMounted(() => void callHistory.follow());

const time = computed(() => dateFormat(locale.value, { hour: "2-digit", minute: "2-digit" }));
const entries = computed(() => visible(callHistory.state.list, Date.now()));
const days = computed(() =>
  byDay(entries.value).map((day) => ({
    key: day.key,
    label: callDay(day.atMs, Date.now(), locale.value),
    rows: day.entries.map((entry) => {
      const caller = callerOf(entry.conversation);
      const { kind, labelKey, outcomeKey } = describeCall(entry);
      return { entry, kind, caller, name: caller.name || t("callLog.unknown"), words: t(outcomeKey ?? labelKey), video: entry.media.video };
    }),
  }))
);

const clearing = ref(false);
const busy = ref(false);
async function clearAll(): Promise<void> {
  busy.value = true;
  try {
    await callHistory.clear();
    clearing.value = false;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="call-log" :class="{ 'is-empty': !entries.length }" data-call-history>
    <header class="call-log__head">
      <h1 class="call-log__title">{{ t("shell.nav.calls") }}</h1>
      <IconButton v-if="entries.length" :icon="deleteSymbol" :label="t('callLog.clearYes')" data-call-history-clear @click="clearing = true" />
    </header>
    <div v-if="entries.length" class="call-log__scroll">
      <section v-for="day in days" :key="day.key" :aria-label="day.label">
        <h2 class="call-log__day">{{ day.label }}</h2>
        <ul class="call-log__rows">
          <li
            v-for="row in day.rows"
            :key="row.entry.id"
            class="call-log__row"
            :class="{ 'is-missed': row.entry.missed, 'is-active': row.entry.id === props.active }"
            :data-sheet="row.entry.id === props.active ? 'chat' : undefined"
            :style="row.entry.id === props.active ? chatTint(row.caller.src, row.caller.accent) : undefined"
            :data-call-entry="row.kind"
          >
            <button type="button" class="call-log__open m3-interactive m3-ring-in" :aria-current="row.entry.id === props.active || undefined" data-call-open @click="emit('open', row.entry)">
              <span class="m3-state motion-state" aria-hidden="true"></span>
              <Avatar class="call-log__face" :name="row.name" :src="row.caller.src" :accent="row.caller.accent" :square="row.caller.group" />
              <span class="call-log__name is-marked"><span>{{ row.name }}</span><MaterialSymbol v-if="row.caller.alarm" small class="m3-icon" :icon="warning" :label="t(row.caller.alarm)" /></span>
              <span class="call-log__kind"><MaterialSymbol small class="m3-icon" :icon="CALL_ICONS[row.kind]" />{{ row.words }}</span>
              <time class="call-log__time">{{ time.format(row.entry.startedMs) }}</time>
            </button>
            <IconButton
              v-if="row.caller.callable"
              class="call-log__back"
              :icon="row.video ? videocam : call"
              :label="t(row.video ? 'callLog.videoBack' : 'callLog.voiceBack', { name: row.name })"
              data-call-back
              @click="calls.request(row.entry.conversation, row.video)"
            />
          </li>
        </ul>
      </section>
      <p class="call-log__note">{{ t("callLog.localOnly") }}</p>
    </div>
    <div v-else-if="callHistory.state.loaded" class="call-log__none">
      <MaterialSymbol class="m3-icon" :icon="call" />
      <h2>{{ t("shell.nav.callsEmpty") }}</h2>
      <p>{{ t("shell.nav.callsBody") }}</p>
      <Button variant="main" size="m" :icon="call" @click="emit('start')">{{ t("shell.nav.startCall") }}</Button>
    </div>

    <Sheet :open="clearing" :title="t('callLog.clearTitle')" role="alertdialog" @close="clearing = false">
      <p class="call-log__ask">{{ t("callLog.clearBody") }}</p>
      <div class="m3-sheet__answers">
        <Button size="m" variant="danger" :icon="deleteSymbol" :disabled="busy" data-call-history-clear-yes @click="clearAll">{{ t("callLog.clearYes") }}</Button>
        <Button size="m" variant="hollow" :disabled="busy" @click="clearing = false">{{ t("shell.cancel") }}</Button>
      </div>
    </Sheet>
  </div>
</template>
