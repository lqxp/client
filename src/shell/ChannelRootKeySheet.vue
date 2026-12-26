<script setup lang="ts">
/**
 * Saves the owner's root key as a file sealed under a passphrase, so the
 * channel can be kept alive from somewhere else. The core seals it; the page
 * only hands the file to the browser.
 */
import { ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { MIN_KEY_PASSPHRASE } from "@/qxp2/protocol";
import { channel } from "@/qxp2/store/channel";
import { errorText } from "./errors";
import Sheet from "@/ui/m3/Sheet.vue";
import Button from "@/ui/m3/Button.vue";
import TextField from "@/ui/m3/TextField.vue";
import { download } from "@/ui/icons/symbols";

const props = defineProps<{ open: boolean; name: string }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

const passphrase = ref("");
const busy = ref(false);
const error = ref("");

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    passphrase.value = "";
    error.value = "";
  }
);

/** The browser saves the bytes under a name of its own making; the object URL lives for the click only. */
function saveFile(bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/octet-stream" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${props.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "channel"}.root-key`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function save(): Promise<void> {
  if (busy.value) return;
  if ([...passphrase.value].length < MIN_KEY_PASSPHRASE) {
    error.value = t("shell.channel.rootWeak");
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    saveFile(await channel.exportRootKey(passphrase.value));
    channel.notify(t("shell.channel.rootSaved"));
    emit("close");
  } catch (err) {
    const code = errorCode(err);
    error.value = code === "invalid" ? t("shell.channel.rootWeak") : errorText(t, code);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Sheet :open="open" :title="t('shell.channel.rootTitle')" @close="emit('close')">
    <form class="settings-block" novalidate data-channel-root-key @submit.prevent="save">
      <p class="settings-block__hint">{{ t("shell.channel.rootBody") }}</p>
      <TextField v-model="passphrase" type="password" :label="t('shell.channel.rootPassphrase')" :supporting="t('shell.channel.rootHint')" :counter="false" autocomplete="new-password" data-channel-root-passphrase />
      <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
      <div class="settings-block__pair">
        <Button variant="text" @click="emit('close')">{{ t("shell.cancel") }}</Button>
        <Button variant="filled" type="submit" :icon="download" :disabled="busy" data-channel-root-save>{{ t("shell.channel.rootSave") }}</Button>
      </div>
    </form>
  </Sheet>
</template>
