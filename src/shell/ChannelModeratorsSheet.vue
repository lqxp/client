<script setup lang="ts">
/**
 * The owner's list of moderators: who may post, who was revoked, and a form
 * to certify a key a follower sent. Revoking asks first, in this sheet.
 */
import { ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { channel } from "@/qxp2/store/channel";
import { byteLength, MAX_NAME_BYTES } from "@/qxp2/store/channelRules";
import type { ChannelModeratorView } from "@/qxp2/protocol";
import { channelErrorText } from "./errors";
import ChannelConfirm from "./ChannelConfirm.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Button from "@/ui/m3/Button.vue";
import TextField from "@/ui/m3/TextField.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import { personAdd } from "@/ui/icons/symbols";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

const key = ref("");
const name = ref("");
const revoking = ref<ChannelModeratorView | null>(null);
const busy = ref(false);
const error = ref("");

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    key.value = "";
    name.value = "";
    revoking.value = null;
    error.value = "";
  }
);

async function run(action: () => Promise<void>, context: "addModerator" | "revokeModerator"): Promise<boolean> {
  if (busy.value) return false;
  busy.value = true;
  error.value = "";
  try {
    await action();
    return true;
  } catch (err) {
    error.value = channelErrorText(t, errorCode(err), context);
    return false;
  } finally {
    busy.value = false;
  }
}

async function add(): Promise<void> {
  const shown = name.value.trim();
  if (!key.value.trim() || !shown) return;
  if (byteLength(shown) > MAX_NAME_BYTES) {
    error.value = t("shell.channel.nameTooLong");
    return;
  }
  if (await run(() => channel.addModerator(key.value.trim(), shown), "addModerator")) {
    channel.notify(t("shell.channel.added", { name: shown }));
    key.value = "";
    name.value = "";
  }
}

async function revoke(): Promise<void> {
  const target = revoking.value;
  if (target && (await run(() => channel.revokeModerator(target.moderator), "revokeModerator"))) revoking.value = null;
}
</script>

<template>
  <Sheet :open="open" :title="t('shell.channel.modsTitle')" detent="half" @close="emit('close')">
    <ChannelConfirm
      v-if="revoking"
      :text="t('shell.channel.revokeConfirm', { name: revoking.name })"
      :yes="t('shell.channel.revokeYes')"
      :busy="busy"
      :error="error"
      @cancel="revoking = null"
      @confirm="revoke"
    />
    <div v-else class="settings-block" data-channel-moderators>
      <List v-if="channel.state.moderators.length" :label="t('shell.channel.modsTitle')">
        <ListItem v-for="m in channel.state.moderators" :key="m.moderator" :headline="m.name" :data-moderator="m.moderator">
          <template #trailing>
            <span v-if="m.revoked" class="chat__chip" data-moderator-revoked>{{ t("shell.channel.revoked") }}</span>
            <Button v-else variant="outlined" :data-moderator-revoke="m.name" @click="revoking = m">{{ t("shell.channel.revoke") }}</Button>
          </template>
        </ListItem>
      </List>
      <p v-else class="settings-block__hint">{{ t("shell.channel.modsEmpty") }}</p>
      <form class="settings-block" novalidate @submit.prevent="add">
        <h3 class="settings-block__label">{{ t("shell.channel.addTitle") }}</h3>
        <TextField v-model="key" :label="t('shell.channel.addKey')" :counter="false" data-moderator-key />
        <TextField v-model="name" :label="t('shell.channel.addName')" :supporting="t('shell.channel.addNameHint')" data-moderator-name />
        <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
        <div class="settings-block__pair">
          <Button variant="filled" type="submit" :icon="personAdd" :disabled="busy || !key.trim() || !name.trim()" data-moderator-add>{{ t("shell.channel.addSubmit") }}</Button>
        </div>
      </form>
    </div>
  </Sheet>
</template>
