<script setup lang="ts">
/**
 * The public @name, after the words and before the chats. AppShell.vue shows
 * it once `atNames` is set, which does when the server offers
 * names; until then only the capture screens and the tests open it.
 */
import { computed, onScopeDispose, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import PilePage from "@/shell/arrival/PilePage.vue";
import PileWay from "@/shell/arrival/PileWay.vue";
import { isAtName, type AtNames } from "@/shell/arrival/atName";
import BigField from "@/ui/BigField.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check, error as errorMark } from "@/ui/icons/symbols";

const props = defineProps<{ names: AtNames }>();
/** The name taken, or "" for "Later". */
const emit = defineEmits<{ done: [name: string] }>();
const { t } = useI18n();
const typed = ref("");
const name = computed(() => typed.value.trim().replace(/^@/, ""));
const state = ref<"" | "free" | "taken" | "reserved">("");
const refused = ref("");
const busy = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
onScopeDispose(() => clearTimeout(timer));

watch(name, (asked) => {
  clearTimeout(timer);
  state.value = "";
  refused.value = "";
  if (!isAtName(asked)) return;
  timer = setTimeout(() => {
    props.names.check(asked).then(
      (answer) => {
        // The answer to an earlier name says nothing about this one.
        if (asked === name.value) state.value = answer;
      },
      (error: unknown) => {
        if (asked === name.value) refused.value = errorText(t, errorCode(error));
      }
    );
  }, 400);
});

const status = computed<{ tone: "" | "ok" | "no"; text: string }>(() => {
  if (refused.value) return { tone: "no", text: refused.value };
  if (state.value) return { tone: state.value === "free" ? "ok" : "no", text: t(`shell.arrival.${state.value}`) };
  return { tone: "", text: isAtName(name.value) ? "" : t("shell.arrival.atRule") };
});

async function claim(): Promise<void> {
  if (busy.value || state.value !== "free") return;
  const asked = name.value;
  busy.value = true;
  try {
    await props.names.claim(asked);
    emit("done", asked);
  } catch (error) {
    // Someone took it in between.
    if (errorCode(error) === "conflict") state.value = "taken";
    else refused.value = errorText(t, errorCode(error));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <PilePage :title="t('shell.arrival.atTitle')" ground="green" focus="field" :refused="status.tone === 'no'" data-arrival="at" @submit="claim">
    <BigField v-model="typed" class="big-field--name" :label="t('shell.arrival.atTitle')" hide-label prefix="@" name="atName" autocomplete="off" :maxlength="33" :tone="status.tone" describedby="at-status">
      <p id="at-status" :class="['pile__verdict', { 'is-said': status.tone }]" :role="status.tone === 'no' ? 'alert' : 'status'"><MaterialSymbol v-if="status.tone" class="m3-icon" :icon="status.tone === 'ok' ? check : errorMark" /><span>{{ status.text }}</span></p>
    </BigField>
    <template #main><button class="pile__main" type="submit" :aria-disabled="state !== 'free' || busy" :aria-busy="busy">{{ t("shell.recovery.next") }}</button></template>
    <template #ways><PileWay ground="slate" data-arrival-later @click="emit('done', '')">{{ t("shell.arrival.later") }}</PileWay></template>
  </PilePage>
</template>

<style>
@layer components {
  .pile .pile__verdict {
    display: flex;
    flex: 1 0 100%;
    align-items: center;
    gap: calc(8 * var(--u));
    min-block-size: calc(44 * var(--u));
    padding: 0 var(--_side) calc(10 * var(--u));
    color: var(--_quiet);
    font-size: calc(var(--help, 14.5) * var(--t));
    font-weight: var(--sheet-plain);
    line-height: var(--sheet-line);
  }

  .pile .pile__verdict.is-said {
    color: var(--sheet-alarm);
    font-size: calc(var(--help, 14.5) * 1.36 * var(--t));
    font-weight: var(--sheet-bold);
    --_icon: calc(var(--help, 14.5) * 1.8 * var(--t));
  }
}
</style>
