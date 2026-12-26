<script setup lang="ts">
/**
 * Forward: a bottom sheet with the chats to send a copy to, up to 8.
 * It asks the core first (`forwardInfo`): a message it refuses (deleted,
 * expired, view-once) gets the honest reason and nothing to choose; a file
 * is not offered to groups, which carry no files yet. Only the "Forwarded"
 * mark travels, never who wrote it or where it was.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import Checkbox from "@/ui/m3/Checkbox.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Snackbar from "@/ui/m3/Snackbar.vue";
import { conversations } from "@/qxp2/store/conversations";
import { attachments } from "@/qxp2/store/attachments";
import { session } from "@/qxp2/store/session";
import { messageId } from "@/qxp2/decode";
import { errorCode } from "@/qxp2/client";
import type { ForwardInfo } from "@/qxp2/protocol";
import { forwardIntent } from "./intent";
import { forwardInfo, forwardTo } from "./store";
import { MAX_TARGETS, pickable, refusalOf, toggle, type Refusal } from "./targets";

const { t } = useI18n();

const info = ref<ForwardInfo | null>(null);
const refusal = ref<Refusal | null>(null);
const selected = ref<string[]>([]);
const busy = ref(false);
/** How many chats got a copy, for the confirmation. */
const doneCount = ref(0);
const doneOpen = ref(false);
const open = computed(() => forwardIntent.value !== null);

const blocked = computed(() => new Set(session.state.snapshot.contacts.filter((c) => c.blocked).map((c) => c.conversation as string)));
const choices = computed(() => pickable(conversations.summaries.value, blocked.value, info.value?.file ?? false));

watch(
  () => forwardIntent.value?.message.id,
  async (id) => {
    info.value = null;
    refusal.value = null;
    selected.value = [];
    if (!id) return;
    try {
      const found = await forwardInfo(id);
      const body = forwardIntent.value?.message.body;
      // A file that is not on this device cannot be handed back to the core.
      if (found.file && body?.kind === "attachment" && attachments.lookup.parts(messageId(id))?.full.state !== "ready") refusal.value = "download";
      else info.value = found;
    } catch (err) {
      refusal.value = refusalOf(errorCode(err));
    }
  },
  { immediate: true }
);

function close(): void {
  forwardIntent.value = null;
}

async function send(): Promise<void> {
  const id = forwardIntent.value?.message.id;
  if (!id || busy.value || selected.value.length === 0) return;
  busy.value = true;
  try {
    const copies = await forwardTo(id, selected.value);
    doneCount.value = copies.length;
    doneOpen.value = true;
    close();
  } catch (err) {
    refusal.value = refusalOf(errorCode(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Sheet :open="open" :title="t('forward.title')" @close="close">
    <p v-if="refusal" class="forward__refusal" role="alert" data-forward-refusal>{{ t(`forward.refused.${refusal}`) }}</p>
    <template v-if="info">
      <p v-if="info.file" class="forward__hint" data-forward-file-hint>{{ t("forward.refused.fileToGroup") }}</p>
      <List :label="t('forward.title')">
        <ListItem
          v-for="choice in choices"
          :key="choice.id"
          :headline="choice.summary.title"
          :supporting="choice.reason ? t(`forward.refused.${choice.reason}`) : ''"
          interactive
          :disabled="choice.reason !== null || (!selected.includes(choice.id) && selected.length >= MAX_TARGETS)"
          :selected="selected.includes(choice.id)"
          data-forward-target
          @click="selected = toggle(selected, choice.id)"
        >
          <template #leading><Avatar :name="choice.summary.title" :src="choice.summary.avatarSrc" :accent="choice.summary.accent" size="md" /></template>
          <template #trailing>
            <Checkbox :model-value="selected.includes(choice.id)" :disabled="choice.reason !== null || (!selected.includes(choice.id) && selected.length >= MAX_TARGETS)" :aria-label="choice.summary.title" @update:model-value="selected = toggle(selected, choice.id)" />
          </template>
        </ListItem>
      </List>
      <p v-if="choices.length === 0" class="forward__hint">{{ t("forward.none") }}</p>
      <p v-if="selected.length >= MAX_TARGETS" class="forward__hint" data-forward-max>{{ t("forward.max", { count: String(MAX_TARGETS) }) }}</p>
    </template>
    <template #actions>
      <Button variant="text" @click="close">{{ t("shell.cancel") }}</Button>
      <Button v-if="info" variant="filled" :disabled="busy || selected.length === 0" data-forward-send @click="send">{{ t("forward.send", { count: String(selected.length) }) }}</Button>
    </template>
  </Sheet>
  <Snackbar v-model:open="doneOpen" :message="t('forward.done', { count: String(doneCount) })" data-forward-done />
</template>

<style>
@layer components {
  .forward__refusal,
  .forward__hint {
    margin: var(--s-8) var(--s-16);
    font: var(--t-body-medium);
    color: var(--c-on-surface-variant);
  }

  .forward__refusal {
    color: var(--c-error);
  }
}
</style>
