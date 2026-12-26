<script setup lang="ts">
/**
 * The unlock methods of the privacy settings, or the lock screen, over a
 * seeded vault (screenshot harness, development only). `open` clicks the
 * button of that form; `wrong` also sends it, and the worker refuses it.
 */
import { nextTick, onBeforeUnmount, onMounted, toRaw } from "vue";
import type { VaultView } from "@/qxp2/protocol";
import { session } from "@/qxp2/store/session";
import LockScreen from "@/shell/LockScreen.vue";
import SettingsMock from "./SettingsMock.vue";
import type { SettingsFixture } from "./screenFixtures";
import { refuse, settingsAnswers, useFakeWorker } from "./fakeWorker";

const props = defineProps<{ fixture: SettingsFixture; vault: Partial<VaultView>; lock?: boolean; open?: "passphrase" | "passkey" | "remove"; wrong?: boolean }>();

const before = session.state.snapshot;
const snapshot = { ...before, vault: { ...before.vault, ...props.vault } };
Reflect.set(toRaw(session.state), "snapshot", snapshot);
useFakeWorker({ ...settingsAnswers(), snapshot, "vault.setPassphrase": refuse("credentials"), "vault.unlockPassphrase": { outcome: "wrong", snapshot } });

onBeforeUnmount(() => Reflect.set(toRaw(session.state), "snapshot", before));
onMounted(async () => {
  if (!props.open) return;
  document.querySelector<HTMLButtonElement>("[data-vault-more]")?.click();
  await nextTick();
  document.querySelector<HTMLButtonElement>(`[data-vault-edit="${props.open}"]`)?.click();
  await nextTick();
  if (!props.wrong) return;
  for (const input of document.querySelectorAll<HTMLInputElement>('input[name^="vault"]')) {
    input.value = "several words nobody links";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  await nextTick();
  document.querySelector<HTMLFormElement>("[data-vault-sheet] form")?.requestSubmit();
});
</script>

<template>
  <div v-if="props.lock" :style="{ display: 'flex', blockSize: 'var(--app-viewport-height, 100dvh)' }"><LockScreen /></div>
  <SettingsMock v-else :fixture="props.fixture" detail-open />
</template>
