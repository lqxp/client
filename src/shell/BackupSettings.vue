<script setup lang="ts">
/**
 * Account backups: whether they are on, "back up now", and a restore
 * with the 24 recovery words (to retry one that failed at recovery, or to
 * restore again). Backups turn on by themselves with the recovery words.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Progress from "@/ui/m3/Progress.vue";
import TextField from "@/ui/m3/TextField.vue";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import type { ErrorCode, RestoredBackupView } from "@/qxp2/protocol";
import { errorText } from "@/shell/errors";
import BackupRestoreResult from "@/shell/BackupRestoreResult.vue";
import { replacingWords, wordsShownFor } from "@/shell/arrival/arrival";

const { t } = useI18n();
const state = session.state;

const writing = ref(false);
const written = ref<number | null>(null);
const writeError = ref("");

async function backupNow(): Promise<void> {
  if (writing.value) return;
  writing.value = true;
  writeError.value = "";
  written.value = null;
  try {
    written.value = await session.backup.now();
  } catch (err) {
    writeError.value = errorText(t, errorCode(err));
  } finally {
    writing.value = false;
  }
}

const asking = ref(false);
const words = ref("");
const restoring = ref(false);
const restored = ref<RestoredBackupView | null>(null);
const problem = ref<ErrorCode | null>(null);
const wordCount = computed(() => words.value.trim().split(/\s+/).filter(Boolean).length);

async function restore(): Promise<void> {
  if (restoring.value || wordCount.value !== 24) return;
  restoring.value = true;
  restored.value = null;
  problem.value = null;
  const { account } = state.snapshot.vault;
  try {
    // A typo is caught on the device, before any request.
    if (!(await session.recovery.check(words.value))) {
      problem.value = "invalid";
      return;
    }
    restored.value = await session.backup.restore(account, words.value);
    words.value = "";
  } catch (err) {
    problem.value = errorCode(err);
  } finally {
    restoring.value = false;
  }
}
/** New words: the words page takes over, and can be left without a change. */
function replaceWords(): void {
  replacingWords.value = true;
  wordsShownFor.value = state.snapshot.vault.account;
}
</script>

<template>
  <h3>{{ t("prefs.x.onlyWords") }}</h3>
  <!-- The words are not on this device: only their places are drawn. -->
  <div class="backup-places" aria-hidden="true"><span v-for="n in 24" :key="n"><b>{{ n }}</b><i></i></span></div>
  <div class="huge__choices" data-backup-settings>
    <button type="button" class="huge-button is-main" :disabled="writing || !state.snapshot.backupEnabled" data-backup-now @click="backupNow">{{ t("prefs.x.backupNow") }}</button>
    <p class="huge__note" data-backup-status :data-enabled="state.snapshot.backupEnabled" role="status">
      <template v-if="writing">{{ t("prefs.x.lockWait") }}</template>
      <span v-else-if="state.snapshot.recoveryUnknown" data-recovery-unknown>{{ t("shell.recoveryChange.unknown") }}</span>
      <span v-else-if="written !== null" data-backup-written :data-version="written">{{ t("prefs.x.saved") }}</span>
      <template v-else-if="!state.snapshot.backupEnabled">{{ t("prefs.x.backupOff") }}</template>
    </p>
    <p v-if="writeError" class="huge__error" data-sheet="red" role="alert">{{ writeError }}</p>
    <button type="button" class="huge-button" data-backup-restore-open @click="asking = true">{{ t("prefs.x.restore") }}</button>
    <button v-if="!state.snapshot.recoveryUnknown && !state.snapshot.recoveryRequired" type="button" class="huge-button" data-recovery-replace @click="replaceWords">{{ t("shell.recovery.replace") }}</button>
  </div>
  <Sheet :open="asking" :title="t('prefs.x.restore')" data-backup-sheet @close="asking = false; words = ''">
    <form class="settings-block" novalidate data-backup-restore @submit.prevent="restore">
      <p class="settings-block__hint">{{ t("shell.backup.restoreWords") }}</p>
      <TextField
        v-model="words"
        :label="t('shell.recovery.wordsLabel')"
        name="backupWords"
        :rows="3"
        :maxlength="1024"
        :counter="false"
        autocapitalize="off"
        spellcheck="false"
        :supporting="t('shell.recovery.wordsHint', { count: String(wordCount) })"
      />
      <template v-if="restoring">
        <p class="settings-block__hint" role="status">{{ t("shell.backup.restoring") }}</p>
        <Progress :label="t('shell.backup.restoring')" />
      </template>
      <Button type="submit" class="settings-block__start" variant="tonal" :disabled="restoring || wordCount !== 24">{{ t("shell.backup.restore") }}</Button>
    </form>
    <p v-if="problem === 'invalid'" class="settings-block__error" role="alert">{{ t("shell.recovery.badPhrase") }}</p>
    <BackupRestoreResult v-else :restored="restored" :problem="problem" />
  </Sheet>
</template>

<style>
@layer components {
  .backup-places {
    display: grid;
    grid-auto-flow: column;
    grid-template-rows: repeat(8, auto);
    grid-auto-columns: 1fr;
    gap: calc(4 * var(--u));
  }

  .backup-places span {
    display: flex;
    align-items: center;
    gap: calc(8 * var(--u));
    min-block-size: calc(30 * var(--u));
    padding-inline: calc(8 * var(--u));
    border-radius: calc(6 * var(--u));
    background-color: var(--c-surface-container-high);
    color: var(--c-on-surface-variant);
    font-size: calc(12 * var(--u));
  }

  .backup-places b {
    inline-size: 1.4em;
    text-align: end;
  }

  .backup-places i {
    flex: 1 1 auto;
    block-size: calc(12 * var(--u));
    border-radius: calc(6 * var(--u));
    background-color: var(--c-outline);
    opacity: 0.6;
  }
}
</style>
