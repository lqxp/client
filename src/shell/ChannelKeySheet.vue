<script setup lang="ts">
/**
 * A follower's moderator key for one channel: made once on this device and
 * kept. It is given to the owner, who certifies it; the channel then lets
 * this account post.
 */
import { ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { shownAccount } from "@/qxp2/store/shown";
import { channel } from "@/qxp2/store/channel";
import { errorText } from "./errors";
import Sheet from "@/ui/m3/Sheet.vue";
import Button from "@/ui/m3/Button.vue";
import TextField from "@/ui/m3/TextField.vue";
import { contentCopy } from "@/ui/icons/symbols";

const props = defineProps<{ open: boolean; channelId: string }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

const key = ref("");
const error = ref("");

watch(
  [() => props.open, () => props.channelId],
  async ([open, id]) => {
    if (!open) return;
    const account = shownAccount();
    key.value = "";
    error.value = "";
    try {
      key.value = await channel.moderatorKey(id, account);
      // Holding a key makes us a moderator in waiting: the screen reads the role again.
      await channel.refresh(account);
    } catch (err) {
      error.value = errorText(t, errorCode(err));
    }
  },
  { immediate: true }
);

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(key.value);
    channel.notify(t("shell.channel.keyCopied"));
  } catch (err) {
    console.warn("copy refused", err);
    error.value = t("shell.channel.copyFailed");
  }
}
</script>

<template>
  <Sheet :open="open" :title="t('shell.channel.keyTitle')" @close="emit('close')">
    <div class="settings-block" data-channel-key>
      <p class="settings-block__hint">{{ t("shell.channel.keyBody") }}</p>
      <TextField :model-value="key" :label="t('shell.channel.myKey')" :counter="false" readonly data-channel-key-value />
      <p v-if="!channel.canPost.value" class="settings-block__hint" role="status">{{ t("shell.channel.keyPending") }}</p>
      <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
      <div class="settings-block__pair">
        <Button variant="text" @click="emit('close')">{{ t("shell.cancel") }}</Button>
        <Button variant="filled" :icon="contentCopy" :disabled="!key" data-channel-key-copy @click="copy">{{ t("shell.channel.keyCopy") }}</Button>
      </div>
    </div>
  </Sheet>
</template>
