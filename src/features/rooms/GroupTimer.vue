<script setup lang="ts">
/** How long the group's messages stay: a press sets it for everybody. */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import type { ConversationId, ExpiryTimer } from "@/qxp2/protocol";
import PieceList from "./PieceList.vue";

const props = defineProps<{ group: ConversationId }>();
const { t } = useI18n();
const TIMERS: readonly ExpiryTimer[] = ["off", "min1", "min5", "hour1", "hour8", "day1", "week1", "week4"];
const options = computed(() => TIMERS.map((value) => ({ value, label: t(`shell.privacy.timer.${value}`) })));
const now = computed(() => groups.state.detail[props.group]?.policy.timer ?? groups.groupOf(props.group)?.timer ?? "off");
const busy = ref(false);
const error = ref("");
async function set(timer: ExpiryTimer): Promise<void> {
  if (timer === now.value) return;
  busy.value = true;
  error.value = "";
  try {
    await groups.setTimer(props.group, timer);
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="group-pane" data-group-timer>
    <h3 class="group-pane__label">{{ t("groups.settings.timer") }}</h3>
    <PieceList :options="options" :label="t('groups.settings.timer')" :chosen="now" :busy="busy" @choose="set" />
    <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
  </div>
</template>
