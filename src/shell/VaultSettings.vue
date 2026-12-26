<script setup lang="ts">
/**
 * Protection of this account's data on this device: passphrase
 * (Argon2id), security key or passkey (WebAuthn PRF), auto-lock, erase
 * after repeated wrong attempts, lock now. Honest wording: attempt limits
 * on the web are enforced by the app itself, and the code the
 * server delivers can use the data while the vault is open. The passphrase
 * stays under every other way in, and each change of them asks for it.
 */
import { computed, onBeforeUnmount, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import HugeRow from "@/features/settings/HugeRow.vue";
import LockPictureSetting from "@/shell/settings/LockPictureSetting.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { fingerprint, key, keyboardArrowDown, lock } from "@/ui/icons/symbols";
import Button from "@/ui/m3/Button.vue";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import TextField from "@/ui/m3/TextField.vue";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { acceptablePassphrase, MIN_PASSPHRASE_LENGTH } from "@/qxp2/passphrase";
import { webauthnAvailable, webauthnCreate, WebAuthnError, type NewPasskey } from "@/qxp2/webauthn";

const AUTO_LOCK = [1, 5, 15, 60] as const;
const MAX_FAILURES = [5, 10, 20] as const;

const { t } = useI18n();
const state = session.state;
const vault = computed(() => state.snapshot.vault);
const isProtected = computed(() => vault.value.passphrase || vault.value.webauthn !== null);

const editing = ref<"passphrase" | "passkey" | "key" | "remove" | null>(null);
const current = ref("");
const passphrase = ref("");
const confirm = ref("");
const busy = ref(false);
const error = ref("");
const done = ref("");

const strong = computed(() => acceptablePassphrase(passphrase.value));
const mismatch = computed(() => confirm.value !== "" && confirm.value !== passphrase.value);
const canSave = computed(() => !busy.value && strong.value && confirm.value === passphrase.value && (!vault.value.passphrase || current.value !== ""));
/** The next wrong passphrase would erase the account: here it is refused untried. */
const lastTry = computed(() => vault.value.passphrase && vault.value.maxFailures !== null && vault.value.failures + 1 >= vault.value.maxFailures);

const autoLockOptions = computed(() => [...AUTO_LOCK.map((m) => ({ value: String(m), label: t(`prefs.x.min${m}`) })), { value: "off", label: t("prefs.x.never") }]);
const failureOptions = computed(() => [...MAX_FAILURES.map((m) => ({ value: String(m), label: t("prefs.x.tries", { count: String(m) }) })), { value: "off", label: t("prefs.x.never") }]);
const more = ref(false);
/** The number of tries asked for, until the person agrees: past it everything here is erased. */
const erasing = ref<number | null>(null);
function chooseErase(value: string): void {
  const max = choice(value, MAX_FAILURES);
  if (max === null) void run(() => session.vault.setMaxFailures(null), t("shell.vault.saved"));
  else if (max !== vault.value.maxFailures) erasing.value = max;
}
async function erase(): Promise<void> {
  const max = erasing.value;
  erasing.value = null;
  await run(() => session.vault.setMaxFailures(max), t("shell.vault.saved"));
}
const sheetTitle = computed(() => (editing.value === "passkey" || editing.value === "key" ? t("prefs.x.passkey") : t("prefs.x.passphrase")));

async function run(task: () => Promise<unknown>, success: string): Promise<void> {
  busy.value = true;
  error.value = "";
  done.value = "";
  try {
    await task();
    done.value = success;
  } catch (err) {
    error.value = err instanceof WebAuthnError ? t(`shell.vault.webauthn.${err.reason}`) : errorCode(err) === "credentials" ? t(lastTry.value ? "shell.vault.lastTry" : "shell.lock.wrong") : errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

/** A passkey made but not saved yet (wrong passphrase): the next try uses it, not a second one. */
let created: NewPasskey | null = null;

function close(): void {
  created?.secret.fill(0);
  created = null;
  current.value = "";
  passphrase.value = "";
  confirm.value = "";
  editing.value = null;
}
onBeforeUnmount(close);

async function savePassphrase(): Promise<void> {
  if (!canSave.value) return;
  await run(() => session.vault.setPassphrase(passphrase.value, current.value), t("shell.vault.passphraseSet"));
  if (error.value) current.value = "";
  else close();
}

async function removePassphrase(): Promise<void> {
  if (busy.value || !current.value) return;
  await run(() => session.vault.removeProtection("passphrase", current.value), t("shell.vault.passphraseRemoved"));
  if (error.value) current.value = "";
  else close();
}

async function savePasskey(): Promise<void> {
  if (busy.value || !current.value) return;
  const { account } = vault.value;
  await run(async () => {
    created ??= await webauthnCreate(state.snapshot.login ?? "");
    await session.vault.addWebAuthn(account, created, current.value);
  }, t("shell.vault.securityKeyAdded"));
  if (error.value) current.value = "";
  else close();
}

function choice(value: string | number, allowed: readonly number[]): number | null {
  const n = Number(value);
  return allowed.find((a) => a === n) ?? null;
}
</script>

<template>
  <h3>{{ t("prefs.x.locks") }}</h3>
  <template v-if="isProtected">
    <ChoiceGroup :model-value="vault.autoLockMinutes === null ? 'off' : String(vault.autoLockMinutes)" :options="autoLockOptions" :label="t('prefs.x.locks')" :disabled="busy" data-auto-lock @update:model-value="(v) => run(() => session.vault.setAutoLock(choice(v, AUTO_LOCK)), t('shell.vault.saved'))" />
    <button type="button" class="huge-button is-main" :disabled="busy" @click="run(() => session.vault.lock(), '')"><MaterialSymbol class="m3-icon" :icon="lock" />{{ t("prefs.x.lockNow") }}</button>
    <button v-if="!more" type="button" class="huge__more" aria-expanded="false" data-vault-more @click="more = true">{{ t("prefs.x.more") }}<MaterialSymbol class="m3-icon" :icon="keyboardArrowDown" /></button>
  </template>
  <template v-if="more || !isProtected">
    <HugeRow :icon="key" :label="t('prefs.x.passphrase')" :value="t(vault.passphrase ? 'prefs.x.isSet' : 'prefs.x.noneF')" :disabled="busy" data-vault-edit="passphrase" @click="close(); editing = 'passphrase'" />
    <HugeRow v-if="vault.passphrase || vault.webauthn" :icon="fingerprint" :label="t('prefs.x.passkey')" :value="t(vault.webauthn ? 'prefs.x.isSet' : 'prefs.x.noneF')" :disabled="busy" data-vault-edit="passkey" @click="close(); editing = vault.webauthn ? 'key' : 'passkey'" />
  </template>
  <template v-if="more && isProtected">
    <LockPictureSetting />
    <h4>{{ t("prefs.x.erase") }}</h4>
    <ChoiceGroup :model-value="vault.maxFailures === null ? 'off' : String(vault.maxFailures)" :options="failureOptions" :label="t('prefs.x.erase')" :disabled="busy" data-vault-erase @update:model-value="chooseErase" />
    <p class="huge__note" data-row="SE40">{{ t("prefs.hint.SE40") }}</p>
  </template>
  <p v-if="error && !editing" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
  <p class="m3-visually-hidden" role="status">{{ editing ? "" : done }}</p>

  <Sheet :open="editing !== null" :title="sheetTitle" data-vault-sheet @close="close">
    <form v-if="editing === 'passphrase'" class="settings-block" novalidate @submit.prevent="savePassphrase">
      <TextField
        v-if="vault.passphrase"
        v-model="current"
        :label="t('shell.vault.currentPassphrase')"
        name="vaultCurrentPassphrase"
        type="password"
        autocomplete="current-password"
        :maxlength="1024"
        :counter="false"
      />
      <TextField
        v-model="passphrase"
        :label="t('shell.vault.newPassphrase')"
        name="vaultPassphrase"
        type="password"
        autocomplete="new-password"
        :maxlength="1024"
        :counter="false"
        :supporting="t('shell.vault.rule', { count: String(MIN_PASSPHRASE_LENGTH) })"
        :error="passphrase !== '' && !strong ? t('shell.vault.rule', { count: String(MIN_PASSPHRASE_LENGTH) }) : ''"
      />
      <TextField
        v-model="confirm"
        :label="t('shell.vault.repeat')"
        name="vaultPassphraseConfirm"
        type="password"
        autocomplete="new-password"
        :maxlength="1024"
        :counter="false"
        :error="mismatch ? t('shell.onboarding.mismatch') : ''"
      />
      <p v-if="busy" class="settings-block__hint" role="status">{{ t("shell.vault.deriving") }}</p>
      <div class="settings-block__pair">
        <Button type="submit" :disabled="!canSave">{{ t("shell.vault.savePassphrase") }}</Button>
        <Button v-if="vault.passphrase && !vault.webauthn" variant="text" :disabled="busy" data-vault-edit="remove" @click="close(); editing = 'remove'">{{ t("shell.vault.removePassphrase") }}</Button>
      </div>
    </form>
    <form v-else-if="editing === 'remove'" class="settings-block" novalidate @submit.prevent="removePassphrase">
      <TextField
        v-model="current"
        :label="t('shell.vault.currentPassphrase')"
        name="vaultCurrentPassphrase"
        type="password"
        autocomplete="current-password"
        :maxlength="1024"
        :counter="false"
      />
      <p v-if="busy" class="settings-block__hint" role="status">{{ t("shell.vault.deriving") }}</p>
      <div class="settings-block__pair">
        <Button type="submit" :disabled="busy || !current">{{ t("shell.vault.removePassphrase") }}</Button>
        <Button variant="text" :disabled="busy" @click="close">{{ t("shell.cancel") }}</Button>
      </div>
    </form>
    <form v-else-if="editing === 'passkey'" class="settings-block" novalidate @submit.prevent="savePasskey">
      <TextField
        v-model="current"
        :label="t('shell.vault.currentPassphrase')"
        name="vaultCurrentPassphrase"
        type="password"
        autocomplete="current-password"
        :maxlength="1024"
        :counter="false"
      />
      <p v-if="busy" class="settings-block__hint" role="status">{{ t("shell.vault.deriving") }}</p>
      <div class="settings-block__pair">
        <Button type="submit" :disabled="busy || !current || !webauthnAvailable()">{{ t("shell.vault.addSecurityKey") }}</Button>
        <Button variant="text" :disabled="busy" @click="close">{{ t("shell.cancel") }}</Button>
      </div>
    </form>
    <div v-else-if="editing === 'key'" class="settings-block">
      <p>{{ t("shell.vault.securityKeyOn") }}</p>
      <Button variant="tonal" :disabled="busy" data-vault-key-remove @click="run(() => session.vault.removeProtection('webauthn'), t('shell.vault.securityKeyRemoved')).then(() => { if (!error) close(); })">{{ t("shell.vault.removeSecurityKey") }}</Button>
    </div>
    <p v-if="editing === 'passkey' && !webauthnAvailable()" class="settings-block__hint">{{ t("shell.vault.webauthn.unsupported") }}</p>
    <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
  </Sheet>
  <Sheet :open="erasing !== null" role="alertdialog" :title="t('prefs.x.eraseAsk', { count: String(erasing ?? '') })" data-vault-erase-ask @close="erasing = null">
    <p>{{ t("prefs.x.eraseBody", { count: String(erasing ?? "") }) }}</p>
    <p>{{ t("prefs.x.eraseKeep") }}</p>
    <p data-vault-erase-limit>{{ t("shell.vault.eraseHint") }}</p>
    <template #actions>
      <Button variant="text" @click="erasing = null">{{ t("shell.cancel") }}</Button>
      <Button variant="danger" :disabled="busy" data-vault-erase-yes @click="erase">{{ t("prefs.x.eraseYes", { count: String(erasing ?? "") }) }}</Button>
    </template>
  </Sheet>
</template>
