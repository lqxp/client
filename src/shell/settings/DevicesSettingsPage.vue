<script setup lang="ts">
/** Appareils et sauvegardes: the devices, the 24 words' backup, the files kept here, when they download. */
import { computed, ref, watch } from "vue";
import { numberFormat } from "@/utils/intl";
import { useI18n } from "@/composables/useI18n";
import HugeBubbles from "@/features/settings/HugeBubbles.vue";
import type { Subject } from "@/features/settings/types";
import DevicesPage from "@/features/devices/DevicesPage.vue";
import BackupSettings from "@/shell/BackupSettings.vue";
import { devices, download, image, lock } from "@/ui/icons/symbols";
import Button from "@/ui/m3/Button.vue";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import Slider from "@/ui/m3/Slider.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import { errorCode } from "@/qxp2/client";
import { session } from "@/qxp2/store/session";
import { attachments } from "@/qxp2/store/attachments";
import type { AutoDownload, MediaUsage } from "@/qxp2/protocol";
import { errorText } from "@/shell/errors";
import { useAccountSettings } from "./accountSettings";

const open = defineModel<string>("open", { required: true });
defineEmits<{ back: [] }>();
const { t, locale } = useI18n();
const x = (key: string) => t(`prefs.x.${key}`);
const { view, busy, error, run, change } = useAccountSettings();
const usage = ref<MediaUsage | null>(null);
const clearing = ref(false);

async function read(task: () => Promise<MediaUsage>): Promise<void> {
  try {
    usage.value = await task();
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  }
}
void read(() => attachments.usage());
async function clear(): Promise<void> {
  clearing.value = false;
  busy.value = true;
  await read(() => attachments.wipe());
  busy.value = false;
}
const amount = (mb: number) => numberFormat(locale.value, { style: "unit", unit: mb < 1000 ? "megabyte" : "gigabyte", maximumFractionDigits: 1 }).format(mb < 1000 ? mb : mb / 1000);
const size = computed(() => amount((usage.value?.bytes ?? 0) / 1e6));
/** The most this device keeps, in megabytes; a size set before that is none of these keeps its place among them. */
const LIMITS = [200, 500, 1000, 2000, 5000, 10_000] as const;
const limit = ref(0);
const limits = computed(() => [...new Set([...LIMITS, view.value?.device.mediaCacheMb ?? LIMITS[0]])].sort((a, b) => a - b));
watch(view, (now) => (limit.value = now?.device.mediaCacheMb ?? 0));
/** Saved when the bar is let go, not at each point it passes. */
function saveLimit(): void {
  const device = view.value?.device;
  if (device && limit.value !== device.mediaCacheMb) void run(() => session.settings.setDevice({ ...device, mediaCacheMb: limit.value })).then((saved) => saved || (limit.value = device.mediaCacheMb));
}

const WORDS = { never: "tap", wifiOnly: "wifi", always: "always" } as const satisfies Record<AutoDownload, string>;
/** With Maximum the core downloads nothing before a tap, whatever the choice says. */
const held = computed(() => view.value?.account.profile === "maximum");
const mode = computed<AutoDownload>(() => (held.value ? "never" : (view.value?.account.autoDownload ?? "wifiOnly")));
const modes = computed(() => (["never", "wifiOnly", "always"] as const).map((value) => ({ value, label: x(WORDS[value]) })));
const subjects = computed<Subject[]>(() => [
  { id: "devices", label: x("yourDevices"), sheet: "olive", edge: "top", icon: devices },
  { id: "words", label: x("words"), sheet: "green", edge: "top", icon: lock },
  { id: "kept", label: size.value, sheet: "gold", edge: "top", icon: image },
  { id: "download", label: x(WORDS[mode.value]), sheet: "steel", edge: "bottom", icon: download },
]);
</script>

<template>
  <HugeBubbles v-model:open="open" page="devices" sheet="olive" :title="t('prefs.section.devices')" :subjects="subjects" @back="$emit('back')">
    <template #devices><DevicesPage /></template>
    <template #words><BackupSettings /></template>
    <template #kept>
      <h3>{{ x("kept") }}</h3>
      <p class="kept-size" data-media-usage>{{ size }}</p>
      <template v-if="view && limit">
        <h4>{{ x("keepMost") }}</h4>
        <Slider v-model="limit" big :stops="limits" :label="x('keepMost')" :value-text="amount" :disabled="busy" data-media-limit @change="saveLimit" />
      </template>
      <button type="button" class="huge-button is-main" :disabled="busy || !usage?.items" data-media-wipe @click="clearing = true">{{ x("clear") }}</button>
      <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    </template>
    <template #download>
      <h3>{{ x("arrive") }}</h3>
      <ChoiceGroup v-if="view" class="is-three" :model-value="mode" :options="modes" :label="x('arrive')" :disabled="busy || held" data-auto-download @update:model-value="change('autoDownload', $event)" />
      <p v-if="held" class="huge__note" data-auto-download-hint>{{ x("maxWait") }}</p>
      <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    </template>
  </HugeBubbles>
  <Sheet :open="clearing" role="alertdialog" :title="x('clearAsk')" data-media-wipe-confirm @close="clearing = false">
    <p>{{ x("clearBody") }}</p>
    <template #actions>
      <Button variant="text" @click="clearing = false">{{ t("shell.cancel") }}</Button>
      <Button variant="danger" :disabled="busy" data-media-wipe-yes @click="clear">{{ x("clear") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .huge .kept-size {
    font-size: calc(32 * var(--t));
    font-weight: var(--sheet-bold);
  }
}
</style>
