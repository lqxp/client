<script setup lang="ts">
/**
 * Delete for me: the undo snackbar. The core call is made when it
 * closes without an undo (6 s, its close button, leaving the chat or the
 * page). A refusal (our own message still sending) is said here too.
 */
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import Snackbar from "@/ui/m3/Snackbar.vue";
import { errorText } from "@/shell/errors";
import { conversations } from "@/qxp2/store/conversations";
import { deleteRefusal, pending } from "./store";

const { t } = useI18n();
const refused = ref(false);

watch(() => conversations.state.active, () => pending.close());
watch(deleteRefusal, (code) => (refused.value = code !== null));
// The tab goes away: do what was asked rather than lose it.
const leaving = () => pending.close();
onMounted(() => window.addEventListener("pagehide", leaving));
onBeforeUnmount(() => window.removeEventListener("pagehide", leaving));
</script>

<template>
  <Snackbar :open="pending.open.value" :message="t('deleteLocal.done')" :action="t('deleteLocal.undo')" closable data-delete-local-snackbar @update:open="(open: boolean) => !open && pending.close()" @action="pending.undo()" />
  <Snackbar v-model:open="refused" :message="deleteRefusal ? errorText(t, deleteRefusal) : ''" closable data-delete-local-refused />
</template>
