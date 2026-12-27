<script setup lang="ts">
/**
 * Verification ceremony: the QR code first (the
 * machine compares), then the 8 English words in two rows of 4 to read
 * aloud, compare-and-confirm with "They match" / "They don't match". The
 * 60 digits stay under "Show as numbers", or show by default while the
 * core gives no words. Presentational: the container does the core calls.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import QrCode from "@/ui/QrCode.vue";
import { qrCodeScanner, verifiedUser } from "@/ui/icons/symbols";
import { safetyGroups } from "@/ui/qr";
import type { VerifyResult } from "./types";

const props = defineProps<{
  name: string;
  verified: boolean;
  /** QR text of this conversation's safety number; "" while loading. */
  code: string;
  /** The friend's colour, for the code. */
  colour?: string | undefined;
  digits: string;
  /** The core's 8 words, or null when it has none. */
  words: readonly string[] | null;
  result: VerifyResult | null;
  scanning: boolean;
  error: string;
  /** Replaces the opening explanation (a group member: no code to scan). */
  explain?: string;
  /** Replaces what is said once they do not match. */
  denied?: string;
}>();
const emit = defineEmits<{ scan: []; confirm: []; deny: []; unverify: [] }>();
const { t } = useI18n();

const asNumbers = ref(false);
const showDigits = computed(() => props.words === null || asNumbers.value);
const groups = computed(() => safetyGroups(props.digits));
</script>

<template>
  <div class="settings-block verify" data-verify>
    <p v-if="verified" class="verify__state" role="status"><MaterialSymbol class="m3-icon" :icon="verifiedUser" filled />{{ t("shell.safety.isVerified", { name }) }}</p>
    <p>{{ explain || (words ? t("shell.safety.explainWords", { name }) : t("shell.safety.explain", { name })) }}</p>

    <div v-if="code" class="verify__qr">
      <QrCode :value="code" :label="t('shell.safety.qr')" :size="200" :colour="colour" />
      <div class="settings-block">
        <p class="settings-block__hint">{{ t("shell.safety.letScan", { name }) }}</p>
        <Button v-if="!scanning" class="settings-block__start" variant="tonal" :icon="qrCodeScanner" @click="emit('scan')">{{ t("shell.safety.scan") }}</Button>
      </div>
    </div>
    <slot name="scanner" />

    <template v-if="digits || words">
      <span class="settings-block__label">{{ showDigits ? t("shell.safety.digitsLabel") : t("shell.safety.wordsLabel") }}</span>
      <ol v-if="!showDigits && words" class="verify__grid verify__words" :aria-label="t('shell.safety.wordsLabel')" data-safety-words lang="en">
        <li v-for="(word, i) in words" :key="i">{{ word }}</li>
      </ol>
      <p v-else class="verify__grid verify__digits" data-safety-digits :aria-label="t('shell.safety.digitsLabel')">
        <code v-for="(g, i) in groups" :key="i">{{ g }}</code>
      </p>
      <Button v-if="words" class="settings-block__start" variant="text" @click="asNumbers = !asNumbers">{{ asNumbers ? t("shell.safety.showWords") : t("shell.safety.showNumbers") }}</Button>

      <div class="settings-block__pair">
        <Button v-if="!verified" data-safety-confirm @click="emit('confirm')">{{ t("qxp2.safety.confirm") }}</Button>
        <!-- Of a verified contact too: a check that fails takes the mark away. -->
        <Button :variant="verified ? 'tonal' : 'text'" data-safety-deny @click="emit('deny')">{{ t("shell.safety.deny") }}</Button>
        <Button v-if="verified" variant="text" @click="emit('unverify')">{{ t("qxp2.safety.unverify") }}</Button>
      </div>
    </template>

    <p v-if="result === 'match'" class="settings-block__hint" role="status" data-safety-result="match">{{ t("shell.safety.match", { name }) }}</p>
    <p v-else-if="result === 'mismatch'" class="settings-block__error" role="alert" data-safety-result="mismatch">{{ t("shell.safety.mismatch") }}</p>
    <p v-else-if="result === 'saidNo'" class="settings-block__error" role="alert" data-safety-result="said-no">{{ denied || t("shell.safety.denied", { name }) }}</p>
    <p v-else-if="result === 'notSafetyCode'" class="settings-block__error" role="alert">{{ t("shell.safety.notSafetyCode") }}</p>
    <p v-else-if="result === 'unsupported'" class="settings-block__error" role="alert">{{ t("shell.safety.unsupported") }}</p>
    <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
    <p class="settings-block__hint">{{ t("shell.safety.signed") }}</p>
  </div>
</template>

<style>
@layer components {
  .verify__state {
    display: flex;
    align-items: center;
    gap: var(--s-8);
    margin: 0;
    color: var(--c-success);
    font: var(--t-label-large);
  }

  .verify__qr {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-16) var(--s-24);
    padding: var(--s-16);
    border: var(--card-outline) solid var(--c-outline-variant);
    border-radius: var(--r-large);
  }

  .verify__qr .qr-code {
    margin: 0;
  }

  .verify__qr > .settings-block {
    flex: 1 1 12rem;
  }

  .verify__grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--s-8);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Four in a row where the longest word (9 letters) has room, fewer where it has not: none breaks. */
  .verify__grid.verify__words {
    grid-template-columns: repeat(auto-fit, minmax(max(6.5rem, (100% - 3 * var(--s-8)) / 4), 1fr));
  }

  .verify__grid > * {
    padding: var(--s-12) var(--s-4);
    border-radius: var(--r-medium);
    background-color: var(--c-surface-container-highest);
    color: var(--c-on-surface);
    font-size: var(--t-title-medium-size);
    font-weight: var(--t-title-medium-weight);
    font-variant-numeric: tabular-nums;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .verify__digits > * {
    font-family: inherit;
  }

  @media (width < 600px) {
    .verify__digits {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
}
</style>
