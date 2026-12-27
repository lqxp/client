<script setup lang="ts">
/**
 * Verification ceremony: the QR code first (the
 * machine compares), then the 8 English words in two rows of 4 to read
 * aloud, compare-and-confirm with "They match" / "They don't match". The
 * 60 digits stay under "Show as numbers", or show by default while the
 * core gives no words. Presentational: the container does the core calls.
 */
import { computed, onBeforeUnmount, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import QrCode from "@/ui/QrCode.vue";
import { qrCodeScanner, verifiedUser } from "@/ui/icons/symbols";
import { readsFirstHalf, safetyGroups } from "@/ui/qr";
import "@/styles/sheets.css";
import type { VerifyResult } from "./types";

const props = defineProps<{
  name: string;
  verified: boolean;
  /** QR text of this conversation's safety number; "" while loading. */
  code: string;
  /** The friend's colour, for the code. */
  colour?: string | undefined;
  /** The friend's two tints, for the sheet's ground. */
  tint?: Record<string, string> | undefined;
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
/** The eight words as the two halves read aloud, mine first; `null` without a key to tell by (a group member). */
const halves = computed(() => {
  const first = readsFirstHalf(props.code);
  if (first === null || props.words?.length !== 8) return null;
  const [head, tail] = [props.words.slice(0, 4), props.words.slice(4)];
  return [
    { id: "mine", title: t("shell.safety.youRead"), words: first ? head : tail },
    { id: "theirs", title: t("shell.safety.reads", { name: props.name }), words: first ? tail : head },
  ];
});

/** On a phone one way is open and the other waits as a band; beside each other where there is room. */
const media = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia("(width < 600px)") : null;
const narrow = ref(media?.matches ?? false);
const onWidth = (event: MediaQueryListEvent): void => {
  narrow.value = event.matches;
};
media?.addEventListener("change", onWidth);
onBeforeUnmount(() => media?.removeEventListener("change", onWidth));
const chosen = ref<"together" | "phone">("together");
const way = computed(() => (props.code ? chosen.value : "phone"));
const shut = (id: "together" | "phone"): boolean => narrow.value && way.value !== id;
</script>

<template>
  <div class="verify" data-verify>
    <p v-if="verified" class="verify__state" role="status"><MaterialSymbol class="m3-icon" :icon="verifiedUser" filled />{{ t("shell.safety.isVerified", { name }) }}</p>
    <div class="verify__ways">
      <section v-if="code" :class="['verify__way', { 'is-shut': shut('together') }]" data-verify-way="together" data-sheet="chat" :style="tint">
        <h2 class="verify__name">
          <button v-if="shut('together')" type="button" class="verify__open m3-interactive" aria-expanded="false" data-verify-open="together" @click="chosen = 'together'">{{ t("shell.safety.together") }}</button>
          <template v-else>{{ t("shell.safety.together") }}</template>
        </h2>
        <div v-if="!shut('together')" class="verify__body">
          <p>{{ t("shell.safety.togetherBoth", { name }) }}</p>
          <QrCode :value="code" :label="t('shell.safety.qr')" :size="320" :colour="colour" />
          <Button v-if="!scanning" :variant="narrow ? 'main' : 'hollow'" :icon="qrCodeScanner" @click="emit('scan')">{{ t("shell.safety.scan") }}</Button>
          <slot name="scanner" />
        </div>
      </section>

      <section :class="['verify__way', { 'is-shut': shut('phone') }]" data-verify-way="phone" :data-sheet="shut('phone') ? 'blue' : 'chat'" :style="shut('phone') ? undefined : tint">
        <h2 class="verify__name">
          <button v-if="shut('phone')" type="button" class="verify__open m3-interactive" aria-expanded="false" data-verify-open="phone" @click="chosen = 'phone'">{{ t("shell.safety.onThePhone") }}</button>
          <template v-else>{{ t("shell.safety.onThePhone") }}</template>
        </h2>
        <!-- Kept in the page while shut: the words are not drawn until asked for. -->
        <div v-show="!shut('phone')" class="verify__body">
          <p>{{ explain || (showDigits ? t("shell.safety.explain", { name }) : t(halves ? "shell.safety.readHalves" : "shell.safety.readAloud")) }}</p>
          <template v-if="digits || words">
            <div v-if="!showDigits && halves" class="verify__halves" data-safety-words>
              <div v-for="half in halves" :key="half.id" class="verify__half" :data-safety-half="half.id" :data-sheet="half.id === 'mine' ? 'blue' : undefined">
                <h3>{{ half.title }}</h3>
                <ul lang="en">
                  <li v-for="word in half.words" :key="word">{{ word }}</li>
                </ul>
              </div>
            </div>
            <ol v-else-if="!showDigits && words" class="verify__grid verify__words" :aria-label="t('shell.safety.wordsLabel')" data-safety-words lang="en">
              <li v-for="(word, i) in words" :key="i">{{ word }}</li>
            </ol>
            <p v-else class="verify__grid verify__digits" data-safety-digits :aria-label="t('shell.safety.digitsLabel')">
              <code v-for="(g, i) in groups" :key="i">{{ g }}</code>
            </p>
            <div class="verify__answers">
              <Button v-if="!verified" variant="main" data-safety-confirm @click="emit('confirm')">{{ showDigits ? t("qxp2.safety.confirm") : t("shell.safety.same") }}</Button>
              <!-- Of a verified contact too: a check that fails takes the mark away. -->
              <Button variant="hollow" data-safety-deny @click="emit('deny')">{{ showDigits ? t("shell.safety.deny") : t("shell.safety.different") }}</Button>
              <Button v-if="verified" variant="text" @click="emit('unverify')">{{ t("qxp2.safety.unverify") }}</Button>
            </div>
            <Button v-if="words" class="verify__numbers" variant="text" @click="asNumbers = !asNumbers">{{ asNumbers ? t("shell.safety.showWords") : t("shell.safety.showNumbers") }}</Button>
          </template>
          <p>{{ t("shell.safety.signed") }}</p>
        </div>
      </section>
    </div>

    <p v-if="result === 'match'" class="settings-block__hint" role="status" data-safety-result="match">{{ t("shell.safety.match", { name }) }}</p>
    <p v-else-if="result === 'mismatch'" class="settings-block__error" role="alert" data-safety-result="mismatch">{{ t("shell.safety.mismatch") }}</p>
    <p v-else-if="result === 'saidNo'" class="settings-block__error" role="alert" data-safety-result="said-no">{{ denied || t("shell.safety.denied", { name }) }}</p>
    <p v-else-if="result === 'notSafetyCode'" class="settings-block__error" role="alert">{{ t("shell.safety.notSafetyCode") }}</p>
    <p v-else-if="result === 'unsupported'" class="settings-block__error" role="alert">{{ t("shell.safety.unsupported") }}</p>
    <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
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

  .verify {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--s-8);
    min-block-size: 0;
  }

  .verify__ways {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--s-4);
  }

  .verify__way {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--s-12);
    padding: var(--s-16) var(--s-12);
    border-radius: var(--r-large);
  }

  .verify__way.is-shut {
    flex: none;
  }

  .verify__name {
    margin: 0;
    padding-inline: var(--s-8);
    font: var(--t-title-large);
  }

  .verify__open {
    display: block;
    inline-size: 100%;
    min-block-size: 48px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
  }

  .verify__body {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
  }

  .verify__answers {
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
  }

  /* A quiet text in the page's own ink, never the theme's blue. */
  .verify__body .verify__numbers {
    --_fg: var(--_ink);

    align-self: center;
  }

  .verify__body .qr-code {
    align-self: center;
    margin: 0;
  }

  @media (width >= 600px) {
    .verify__ways {
      flex-direction: row;
    }

    .verify__way {
      flex-basis: 0;
    }

    /* The answers stand at the foot of their side. */
    .verify__body {
      flex: 1 1 auto;
    }

    .verify__answers,
    .verify__way[data-verify-way="together"] .m3-button {
      margin-block-start: auto;
    }
  }

  .verify__halves {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }

  .verify__half {
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-extra-small, 4px) var(--r-extra-small, 4px) var(--r-large) var(--r-large);
    background-color: var(--_strong);
  }

  .verify__half[data-sheet] {
    border-radius: var(--r-large) var(--r-large) var(--r-extra-small, 4px) var(--r-extra-small, 4px);
    background-color: var(--_f);
  }

  .verify__half h3 {
    margin: 0 0 var(--s-4);
    font: var(--t-label-large);
  }

  .verify__half ul {
    margin: 0;
    padding: 0;
    list-style: none;
    font: var(--t-headline-small);
    /* The longest word of the list (9 letters) stays whole at 360 px with text at 200 %. */
    font-size: min(var(--t-headline-small-size), 10vw);
    font-weight: var(--w-680);
    overflow-wrap: anywhere;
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
