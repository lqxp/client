<script setup lang="ts">
/**
 * Network state of the conversations: offline (the browser says so),
 * reconnecting to the feed for a while, and messages still waiting for
 * the server. Messages written meanwhile are kept and sent later by the
 * core (queued deposits): the composer stays usable.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { session } from "@/qxp2/store/session";
import NoticeCard from "@/shell/NoticeCard.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { wifiOff } from "@/ui/icons/symbols";

/** A short reconnection is normal (every Poste restart): shown after this delay only. */
const RECONNECT_NOTICE_MS = 5000;

/** `line`: over the field of an open chat, on its page's own colour. */
const props = defineProps<{ line?: boolean }>();
const { t } = useI18n();
const state = session.state;
const online = ref(typeof navigator === "undefined" ? true : navigator.onLine);
const longReconnect = ref(false);
let timer: ReturnType<typeof setTimeout> | null = null;

function update(): void {
  online.value = navigator.onLine;
}

onMounted(() => {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
});
onBeforeUnmount(() => {
  window.removeEventListener("online", update);
  window.removeEventListener("offline", update);
  if (timer !== null) clearTimeout(timer);
});

watch(
  () => state.feed,
  (feed) => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (feed === "connected") longReconnect.value = false;
    else timer = setTimeout(() => (longReconnect.value = true), RECONNECT_NOTICE_MS);
  },
  { immediate: true }
);

const kind = computed<"offline" | "reconnecting" | null>(() => (!online.value ? "offline" : longReconnect.value ? "reconnecting" : null));
</script>

<template>
  <p v-if="kind && props.line" class="network-line" role="status" :data-network="kind"><MaterialSymbol class="m3-icon" :icon="wifiOff" />{{ t(`shell.network.${kind}`) }}</p>
  <NoticeCard v-else-if="kind" role="status" :data-network="kind">
    <p>
      {{ t(`shell.network.${kind}`) }}
      <template v-if="state.snapshot.pending">{{ " " }}{{ t("shell.network.pending", { count: String(state.snapshot.pending) }) }}</template>
    </p>
  </NoticeCard>
</template>

<style>
@layer components {
  .network-line {
    display: flex;
    flex: none;
    align-items: center;
    gap: calc(11 * var(--u));
    margin: calc(12 * var(--u)) calc(28 * var(--u)) 0;
    font-size: calc(14 * var(--t));
    font-weight: var(--sheet-plain);
    line-height: var(--sheet-line);
    --_icon: 22px;
  }
}
</style>
