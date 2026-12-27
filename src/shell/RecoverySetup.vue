<script setup lang="ts">
/**
 * The 24 words, before anything else once the account exists. The core
 * draws them on this device; they are registered after a fresh login with the
 * password. Nobody passes without the file in their hands or three of the
 * words typed back, and no file is given before the server has its words. A
 * refusal keeps the same words. Leaving before either asks first.
 * The words never leave the device and are never stored; coming back to this
 * page draws new ones, asks for the password again and says that an earlier
 * file no longer works.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import { useI18n } from "@/composables/useI18n";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import type { RecoveryChallenge } from "@/qxp2/protocol";
import PilePage from "@/shell/arrival/PilePage.vue";
import PileWay from "@/shell/arrival/PileWay.vue";
import { atDue, atNames } from "@/shell/arrival/atName";
import BusyCube from "@/shell/arrival/BusyCube.vue";
import { heldPassword, saveText, useSlow, wordsShownFor, replacingWords } from "@/shell/arrival/arrival";
import BigField from "@/ui/BigField.vue";
import { check } from "@/ui/icons/symbols";

const { t } = useI18n();

const step = ref<"words" | "check">("words");
const challenge = ref<RecoveryChallenge | null>(null);
const answers = ref<string[]>([]);
/** Opened again after a reload: these words are new, older ones are void. */
const again = heldPassword.get() === "";
/** No password in hand (reload, page left, wrong one): it is asked, and the words stay. */
const asks = computed(() => heldPassword.get() === "" && !registered.value);
const typed = ref("");
/** The server has these words. */
const registered = ref(false);
const saved = ref(false);
const busy = ref(false);
const slow = useSlow(busy);
/** The words come in from the edge, after the cube. */
const move = ref("pile-return");
watch(slow, (on) => (move.value = on ? "pile-away" : "pile-return"), { flush: "sync" });
function turn(next: typeof step.value): void {
  if (next === step.value) return;
  move.value = next === "check" ? "pile-next" : "pile-back";
  step.value = next;
}
const error = ref("");
/** The field the error is about. */
const wrong = ref<"password" | "word" | "">("");
const stack = useTemplateRef<HTMLElement>("stack");

async function draw(): Promise<void> {
  error.value = "";
  try {
    const drawn = await (replacingWords.value ? session.recovery.replace() : session.recovery.generate());
    answers.value = drawn.confirm.map(() => "");
    challenge.value = drawn;
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  }
}
onMounted(draw);
// Once registered, the account no longer asks for this page: it stays until the person goes on.
wordsShownFor.value = session.state.snapshot.vault.account;
const unsafe = (): boolean => challenge.value !== null && !saved.value && wordsShownFor.value !== undefined;
const hold = (event: BeforeUnloadEvent): void => {
  if (unsafe()) event.preventDefault();
};
onMounted(() => window.addEventListener("beforeunload", hold));
onBeforeRouteLeave(() => !unsafe() || window.confirm(t("shell.arrival.wordsWarn")));
// Left, locked or done: the password goes.
onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", hold);
  wordsShownFor.value = undefined;
  replacingWords.value = false;
  heldPassword.drop();
});

/** On to the chats. */
function leave(): void {
  atDue.value = atNames.value !== null;
  wordsShownFor.value = undefined;
}

function fail(text: string, field: typeof wrong.value = ""): void {
  error.value = text;
  wrong.value = field;
}

/** The file, once the server has its words. */
async function save(): Promise<void> {
  const drawn = challenge.value;
  if (!drawn || busy.value || !(await register(drawn.confirm.map((position) => drawn.words[position] ?? "")))) return;
  try {
    // A refused window changes nothing: a file saved before is still good.
    if (await saveText("qxchat-24-words.txt", `${drawn.words.join(" ")}\n`)) saved.value = true;
  } catch {
    fail(t("shell.arrival.saveFailed"));
  }
}

const password = computed(() => (asks.value ? typed.value : heldPassword.get()));

async function focus(name: string): Promise<void> {
  await nextTick();
  stack.value?.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
}

/** `words`: the three asked for, typed back or, for the file, read from the page itself. True once the server has the 24. */
async function register(words: string[]): Promise<boolean> {
  if (busy.value) return false;
  fail("");
  if (registered.value) return true;
  if (!password.value) {
    turn("words");
    fail(t("shell.onboarding.err.enterPassword"), "password");
    await focus("recoveryPassword");
    return false;
  }
  busy.value = true;
  try {
    await session.recovery.confirm(password.value, words);
    registered.value = true;
    typed.value = "";
    heldPassword.drop();
  } catch (err) {
    const code = errorCode(err);
    if (code === "credentials") {
      heldPassword.drop();
      turn("words");
      fail(t("shell.arrival.wrongPassword"), "password");
    } else if (code === "invalid") fail(t("shell.recovery.wrongWord"), "word");
    else fail(errorText(t, code));
  } finally {
    busy.value = false;
  }
  if (wrong.value) await focus(wrong.value === "word" ? "recoveryWord0" : "recoveryPassword");
  return registered.value;
}

/** The main button: the file first, then on. */
function next(): void {
  if (!challenge.value) void draw();
  else if (!saved.value) void save();
  else leave();
}

function written(): void {
  if (asks.value && !typed.value) {
    fail(t("shell.onboarding.err.enterPassword"), "password");
    void focus("recoveryPassword");
    return;
  }
  fail("");
  turn("check");
}

const complete = computed(() => answers.value.every((a) => a.trim() !== ""));
async function typedBack(): Promise<void> {
  const drawn = challenge.value;
  const words = answers.value.map((a) => a.trim().toLowerCase());
  if (!drawn || !complete.value) return focus(`recoveryWord${words.indexOf("")}`);
  // The core compares them when it registers; already registered, it has nothing left to compare.
  if (registered.value && drawn.confirm.some((position, i) => drawn.words[position] !== words[i])) {
    fail(t("shell.recovery.wrongWord"), "word");
    return focus("recoveryWord0");
  }
  if (await register(words)) leave();
}
</script>

<template>
  <div ref="stack" class="arrival-stack" data-recovery-setup>
    <Transition :name="move" appear>
      <BusyCube v-if="slow" key="busy" :label="t('shell.arrival.savingWords')" />
      <PilePage v-else-if="step === 'words'" key="words" :title="t('shell.arrival.myWords')" title-id="recovery-title" kind="words" ground="gold" :above="replacingWords && !registered ? 'slate' : ''" @back="leave" :error="error" data-arrival="recovery" @submit="next">
        <template v-if="challenge">
          <p v-if="again" data-recovery-again>{{ t("shell.arrival.fresh") }}</p>
          <BigField v-if="asks" v-model="typed" type="password" :label="t('shell.arrival.password')" name="recoveryPassword" autocomplete="current-password" :maxlength="1024" :tone="wrong === 'password' ? 'no' : ''" :describedby="error ? 'recovery-title' : ''" @update:model-value="fail('')" />
          <div class="word-grid">
            <ol class="word-grid__columns" data-recovery-words :aria-label="t('shell.recovery.wordsLabel')">
              <li v-for="(word, i) in challenge.words" :key="i" class="word-grid__word"><small aria-hidden="true">{{ i + 1 }}</small><code>{{ word }}</code></li>
            </ol>
          </div>
        </template>
        <template #status><p v-if="challenge" class="pile__status is-strong">{{ t("shell.arrival.wordsWarn") }}</p></template>
        <template #main>
          <button v-if="challenge && !saved" class="pile__main" type="submit" data-recovery-save>{{ t("shell.arrival.download") }}</button>
          <button v-else-if="challenge" class="pile__main" type="submit" :aria-disabled="busy" :aria-busy="busy" data-recovery-next>{{ t("shell.recovery.next") }}</button>
          <button v-else-if="error" class="pile__main" type="submit">{{ t("shell.unreadable.retry") }}</button>
        </template>
        <template v-if="challenge" #ways>
          <PileWay v-if="saved" ground="olive" class="is-new" :icon="check" data-recovery-again-save @click="save">{{ t("shell.arrival.downloaded") }}</PileWay>
          <PileWay ground="slate" data-recovery-written @click="written">{{ t("shell.arrival.written") }}</PileWay>
        </template>
      </PilePage>

      <PilePage v-else-if="challenge" key="check" :title="t('shell.arrival.three')" title-id="recovery-title" kind="short" ground="slate" above="gold" focus="field" :error="error" data-arrival="check" @back="(turn('words'), fail(''))" @submit="typedBack">
        <BigField
          v-for="(position, i) in challenge.confirm"
          :key="position"
          :model-value="answers[i] ?? ''"
          :label="t('shell.recovery.wordNumber', { number: String(position + 1) })"
          :name="`recoveryWord${i}`"
          :data-recovery-position="position"
          autocomplete="off"
          :maxlength="16"
          :tone="wrong === 'word' ? 'no' : ''"
          :describedby="error ? 'recovery-title' : ''"
          @update:model-value="(value: string) => ((answers[i] = value), fail(''))"
        />
        <template #main><button class="pile__main" type="submit" :aria-disabled="!complete || busy" :aria-busy="busy" data-recovery-confirm>{{ t("shell.recovery.next") }}</button></template>
      </PilePage>
    </Transition>
  </div>
</template>
