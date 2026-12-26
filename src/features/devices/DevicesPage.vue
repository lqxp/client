<script setup lang="ts">
/**
 * "My devices": the account's devices as the core lists them, the
 * revocation of another one (asked first, in a bottom sheet), and both
 * sides of a pairing: this browser links a new device, or joins the
 * account held by another one.
 */
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { session } from "@/qxp2/store/session";
import Button from "@/ui/m3/Button.vue";
import LoadingIndicator from "@/ui/m3/LoadingIndicator.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import TextField from "@/ui/m3/TextField.vue";
import QrCode from "@/ui/QrCode.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add } from "@/ui/icons/symbols";
import { onPhone } from "@/shell/settings/onPhone";
import type { ErrorCode, HouseholdDeviceView } from "@/qxp2/protocol";
import { choosePairCode, closePairing, confirmPairing, devices, joinPairing, loadDevices, offerPairing, openJoin, revokeDevice } from "./store";

const { t } = useI18n();
const asking = ref<HouseholdDeviceView | null>(null);
const busy = ref(false);
const revokeError = ref("");
const typed = ref("");
const listError = ref("");

// Other devices change the list (an add, a revocation) through the
// household: the core says so and the list is read again.
let unsubscribe: (() => void) | undefined;
onMounted(async () => {
  unsubscribe = session.onEvents((events) => {
    if (events.some((e) => e.type === "devicesChanged")) void loadDevices().catch(() => {});
  });
  try {
    await loadDevices();
  } catch (error) {
    listError.value = problem(errorCode(error));
  }
});
onUnmounted(() => unsubscribe?.());

const name = computed(() => t("devices.webName"));
const here = computed(() => t(onPhone ? "prefs.x.thisPhone" : "prefs.x.thisComputer"));
const pairing = computed(() => devices.pairing);

function problem(code: ErrorCode): string {
  if (code === "unauthorized") return t("devices.error.wrongPick");
  if (code === "expired" || code === "notFound") return t("devices.error.expired");
  if (code === "untrusted") return t("devices.error.notAuthority");
  if (code === "quota") return t("devices.error.quota");
  if (code === "network" || code === "unavailable") return t("devices.error.network");
  return t("devices.error.failed");
}

async function revoke(): Promise<void> {
  const device = asking.value;
  if (!device) return;
  busy.value = true;
  revokeError.value = "";
  try {
    await revokeDevice(device.id);
    asking.value = null;
  } catch (error) {
    revokeError.value = problem(errorCode(error));
  } finally {
    busy.value = false;
  }
}

function ask(device: HouseholdDeviceView): void {
  revokeError.value = "";
  asking.value = device;
}

function startJoin(): void {
  typed.value = "";
  openJoin();
}
</script>

<template>
  <div class="huge__choices" data-devices>
    <div v-if="!devices.list.length" class="huge__box" data-device-row="this">{{ here }}</div>
    <div v-for="d in devices.list" :key="d.id" class="huge__box" :data-device-row="d.thisDevice ? 'this' : d.id">
      <span>{{ d.thisDevice ? here : d.name }}</span>
      <button v-if="!d.thisDevice" type="button" class="huge-button is-main is-short" :aria-label="`${t('prefs.x.remove')} : ${d.name}`" data-device-remove @click="ask(d)">{{ t("prefs.x.remove") }}</button>
    </div>
    <p v-if="listError" class="huge__error" data-sheet="red" role="alert">{{ listError }}</p>
    <button type="button" class="huge-button is-main" data-devices-link @click="offerPairing(name)"><MaterialSymbol class="m3-icon" :icon="add" />{{ t("prefs.x.link") }}</button>
    <button type="button" class="huge-button" data-devices-join @click="startJoin">{{ t(onPhone ? "prefs.x.joinPhone" : "prefs.x.joinComputer") }}</button>
  </div>

  <Sheet :open="asking !== null" :title="t('prefs.x.removeAsk', { name: asking?.name ?? '' })" role="alertdialog" data-devices-ask @close="asking = null">
    <p class="devices-sheet">{{ t("prefs.x.removeBody") }}</p>
    <p v-if="revokeError" class="devices-sheet devices-sheet__error" role="alert">{{ revokeError }}</p>
    <template #actions>
      <Button variant="text" @click="asking = null">{{ t("shell.cancel") }}</Button>
      <Button variant="danger" :disabled="busy" data-devices-ask-yes @click="revoke">{{ t("prefs.x.remove") }}</Button>
    </template>
  </Sheet>

  <Sheet :open="pairing !== null" :title="pairing?.side === 'join' ? t(onPhone ? 'prefs.x.joinPhone' : 'prefs.x.joinComputer') : t('prefs.x.link')" data-devices-pairing @close="closePairing">
    <div v-if="pairing?.side === 'offer'" class="devices-sheet" data-pairing-side="offer">
      <p>{{ t("devices.offer.scan") }}</p>
      <template v-if="pairing.code">
        <QrCode :value="pairing.code" :label="t('devices.offer.qr')" :size="180" />
        <p class="devices-sheet__code" data-pairing-code>{{ pairing.code }}</p>
      </template>
      <p v-if="pairing.linked" data-pairing-linked>{{ t("devices.offer.linked") }}</p>
      <template v-else-if="pairing.chosen">
        <LoadingIndicator :label="t('devices.offer.adding')" />
        <p>{{ t("devices.offer.adding") }}</p>
      </template>
      <template v-else-if="pairing.codes">
        <p>{{ t("devices.offer.pick") }}</p>
        <div class="devices-sheet__codes">
          <Button v-for="(c, i) in pairing.codes" :key="c" variant="outlined" :data-pairing-pick="c" @click="choosePairCode(i, name)">{{ c }}</Button>
        </div>
      </template>
      <LoadingIndicator v-else-if="!pairing.error" :label="t('devices.waiting')" />
    </div>
    <div v-else-if="pairing?.side === 'join'" class="devices-sheet" data-pairing-side="join">
      <p v-if="pairing.joined" data-pairing-joined>{{ t("devices.joined") }}</p>
      <template v-else-if="pairing.shortCode">
        <p class="devices-sheet__code" data-pairing-short>{{ pairing.shortCode }}</p>
        <LoadingIndicator v-if="pairing.confirmed" :label="t('devices.waiting')" />
        <template v-else>
          <p>{{ t("devices.compare") }}</p>
          <Button data-pairing-same @click="confirmPairing(name)">{{ t("devices.sameCode") }}</Button>
        </template>
      </template>
      <LoadingIndicator v-else-if="pairing.started && !pairing.error" :label="t('devices.waiting')" />
      <form v-else class="devices-sheet__form" @submit.prevent="joinPairing(typed, name)">
        <TextField v-model="typed" :label="t('devices.codeLabel')" name="pairing-code" spellcheck="false" autocomplete="off" />
        <Button type="submit" :disabled="!typed.trim()" data-pairing-join>{{ t("devices.joinAction") }}</Button>
      </form>
    </div>
    <p v-if="pairing?.error" class="devices-sheet devices-sheet__error" role="alert" data-pairing-error>{{ problem(pairing.error) }}</p>
  </Sheet>
</template>

<style>
@layer components {
  .devices-sheet {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
    margin: 0;
    padding: var(--s-8) var(--s-24);
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .devices-sheet p {
    margin: 0;
  }

  .devices-sheet__code {
    color: var(--c-primary);
    font: var(--t-headline-small);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  .devices-sheet__codes {
    display: flex;
    gap: var(--s-8);
  }

  .devices-sheet__codes > * {
    flex: 1;
  }

  .devices-sheet__form {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
  }

  .devices-sheet__error {
    color: var(--c-error);
  }
}
</style>
