<script setup lang="ts">
/** The group's notifications on this device: on, or quiet for a while. The same setting as the chats list's menu. */
import { computed, onMounted } from "vue";
import { useI18n } from "@/composables/useI18n";
import { dateFormat } from "@/utils/intl";
import type { GroupMute } from "./useGroupMute";
import PieceList from "./PieceList.vue";

const props = defineProps<{ mute: GroupMute }>();
const { t, locale } = useI18n();
const HOUR = 3_600_000;
const LENGTHS = [[0, "off"], [HOUR, "hour1"], [8 * HOUR, "hour8"], [7 * 24 * HOUR, "week1"]] as const;
const options = computed(() => LENGTHS.map(([value, key]) => ({ value, label: t(`shell.conversationSettings.mute.${key}`) })));
const until = computed(() => (props.mute.until.value ? t("shell.conversationSettings.mutedUntil", { time: dateFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }).format(props.mute.until.value) }) : ""));
onMounted(() => void props.mute.read());
</script>

<template>
  <div class="group-pane" data-group-mute>
    <h3 class="group-pane__label">{{ until || t("shell.conversationSettings.muteLabel") }}</h3>
    <PieceList :options="options" :label="t('shell.conversationSettings.muteLabel')" :chosen="until ? null : 0" @choose="mute.set" />
    <p v-if="mute.error.value" class="huge__error" data-sheet="red" role="alert">{{ mute.error.value }}</p>
  </div>
</template>
