<script setup lang="ts">
/**
 * A new group, a page in the conversation's place: the name on the gold
 * sheet, then one sheet for each kind of group; the chosen one says what it
 * means and holds the button. An error turns the page red and is its title.
 * The creator is the group's only member and owner.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import { groupNameProblem } from "@/qxp2/store/groupRules";
import type { ConversationId, GroupKind } from "@/qxp2/protocol";
import { initialsOf } from "@/utils/initials";
import CubeSpot from "@/ui/CubeSpot.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check, close } from "@/ui/icons/symbols";
import { onRadioGroupKey } from "@/ui/m3/radioGroup";
import "@/styles/sheets.css";

const emit = defineEmits<{ close: []; created: [id: ConversationId] }>();
const { t } = useI18n();
const KINDS = [
  { id: "classic", ground: "green", hint: "classicHint" },
  { id: "community", ground: "slate", hint: "communityHint" }
] as const satisfies readonly { id: GroupKind; ground: string; hint: string }[];

const root = useTemplateRef<HTMLElement>("root");
const field = useTemplateRef<HTMLTextAreaElement>("field");
const kind = ref<GroupKind>("classic");
const name = ref("");
const busy = ref(false);
const error = ref("");
/** First letters of the first and of the last word. */
const initials = computed(() => {
  const words = name.value.trim().split(/\s+/);
  return name.value.trim() ? initialsOf([words[0], ...(words.length > 1 ? [words.at(-1)] : [])].join(" ")) : "";
});

/** The name gets smaller before it takes a third line. */
function fit(): void {
  const el = field.value;
  if (!el) return;
  for (const step of [0, 1, 2, 3]) {
    el.dataset["step"] = String(step);
    el.style.blockSize = "auto";
    if (el.scrollHeight <= parseFloat(getComputedStyle(el).lineHeight) * 2.2) break;
  }
  el.style.blockSize = `${el.scrollHeight}px`;
}
/** The on-screen keyboard took its room: the button, then the field in use, stay in sight. */
function reveal(): void {
  fit();
  if (document.activeElement !== field.value) return;
  root.value?.querySelector("[type=submit]")?.scrollIntoView({ block: "nearest" });
  root.value?.querySelector(".new-group__name")?.scrollIntoView({ block: "nearest" });
}
watch(name, () => {
  error.value = "";
  // One line of text, also when several are pasted.
  if (/[\r\n]/.test(name.value)) name.value = name.value.replace(/\s*[\r\n]+\s*/g, " ");
  void nextTick(fit);
});
let sized: ResizeObserver | undefined;
onMounted(() => {
  // The group's keys are made while its name is typed; if that fails, creating it makes them.
  groups.prepare().catch(() => undefined);
  field.value?.focus();
  sized = new ResizeObserver(reveal);
  if (root.value) sized.observe(root.value);
});
onBeforeUnmount(() => sized?.disconnect());

async function submit(): Promise<void> {
  if (busy.value) return;
  const problem = groupNameProblem(name.value);
  error.value = problem ? t(`groups.create.${problem}`) : "";
  if (!problem) {
    busy.value = true;
    try {
      return emit("created", await groups.create(name.value, kind.value));
    } catch (err) {
      error.value = errorText(t, errorCode(err));
      busy.value = false;
    }
  }
  await nextTick();
  field.value?.focus();
  reveal();
}
</script>

<template>
  <section v-if="busy" class="new-group new-group--busy" data-sheet="gold" role="status" data-group-pending>
    <CubeSpot kind="busy" class="new-group__cube" />
    <h2 class="new-group__made">{{ name.trim() }}</h2>
    <p class="new-group__doing">{{ t("groups.create.pending") }}</p>
  </section>
  <form v-else ref="root" class="new-group" :data-sheet="error ? 'red' : 'gold'" novalidate aria-labelledby="new-group-title" data-group-create @submit.prevent="submit" @keydown.esc="emit('close')">
    <header class="new-group__head">
      <h2 id="new-group-title" class="new-group__title">{{ t("groups.create.title") }}</h2>
      <IconButton class="new-group__close" :icon="close" :label="t('shell.cancel')" @click="emit('close')" />
    </header>
    <p v-if="error" id="new-group-error" class="new-group__error" role="alert"><span class="new-group__mark" aria-hidden="true">!</span>{{ error }}</p>
    <div class="new-group__room" aria-hidden="true"><span class="new-group__tile">{{ initials }}</span></div>
    <label class="new-group__name">
      <span class="new-group__label">{{ t("groups.create.name") }}</span>
      <textarea ref="field" v-model="name" class="new-group__field" rows="1" autocomplete="off" enterkeyhint="done" :aria-invalid="error ? true : undefined" :aria-describedby="error ? 'new-group-error' : undefined" @keydown.enter.prevent="!$event.isComposing && submit()"></textarea>
    </label>
    <div class="new-group__kinds" role="radiogroup" :aria-label="t('groups.create.kind')" @keydown="onRadioGroupKey">
      <div v-for="it in KINDS" :key="it.id" :class="['new-group__kind', { 'is-open': it.id === kind }]" :data-sheet="it.ground" @click="kind = it.id">
        <div class="new-group__choice m3-ring-in" role="radio" :aria-checked="it.id === kind" :tabindex="it.id === kind ? 0 : -1" :aria-describedby="it.id === kind ? 'new-group-hint' : undefined" :data-group-kind="it.id">
          <span class="new-group__kindname">{{ t(`groups.kind.${it.id}`) }}</span>
          <span class="new-group__radio" aria-hidden="true"><MaterialSymbol v-if="it.id === kind" :icon="check" /></span>
        </div>
        <template v-if="it.id === kind">
          <p id="new-group-hint" class="new-group__hint">{{ t(`groups.create.${it.hint}`) }}</p>
          <button type="submit" class="new-group__submit m3-interactive m3-ring" data-group-create-submit>{{ t("groups.create.submit") }}</button>
        </template>
      </div>
    </div>
  </form>
</template>

<style>
@layer components {
  .new-group {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 0;
    block-size: 100%;
    overflow: hidden auto;
    font-family: var(--font);
    container-type: inline-size;
    --_over: 20px;
    --_side: calc(20 * var(--u));
  }

  .new-group > * {
    flex: none;
  }

  .new-group .m3-icon-button {
    --_fg: var(--_ink);
  }

  .new-group__head {
    display: flex;
    align-items: center;
    gap: calc(8 * var(--u));
    min-block-size: calc(64 * var(--u));
    padding-inline: calc(4 * var(--u)) var(--_side);
  }

  .new-group__close {
    order: -1;
  }

  .new-group__title,
  .new-group__made,
  .new-group__doing,
  .new-group__error,
  .new-group__hint {
    margin: 0;
  }

  .new-group__title {
    font-size: calc(18 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
  }

  .new-group__error {
    display: flex;
    gap: calc(12 * var(--u));
    padding: 0 var(--_side) calc(16 * var(--u));
    font-size: calc(28 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
    text-wrap: balance;
  }

  .new-group__mark {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 1em;
    block-size: 1em;
    border: 3px solid;
    border-radius: 50%;
    font-size: calc(30 * var(--t));
    line-height: 1;
  }

  /* As large as the free room lets it, and gone when there is none. */
  .new-group > .new-group__room {
    flex: 1 1 0;
    display: grid;
    align-items: center;
    min-block-size: 0;
    padding-inline: var(--_side);
    container-type: size;
  }

  .new-group__tile {
    --_d: min(290px, 100cqb - 24px, 100cqi);

    display: grid;
    place-items: center;
    inline-size: var(--_d);
    block-size: var(--_d);
    border-radius: calc(var(--_d) * 0.28);
    background-color: color-mix(in srgb, var(--_ink) 14%, var(--_f));
    font-size: calc(var(--_d) * 0.34);
    font-weight: var(--sheet-bold);
  }

  @container (height < 84px) {
    .new-group__tile {
      display: none;
    }
  }

  .new-group__name {
    display: block;
    padding: calc(16 * var(--u)) var(--_side) calc(16 * var(--u) + var(--_over));
    background-color: var(--_strong);
    cursor: text;
  }

  .new-group__name:focus-within {
    outline: none;
  }

  .new-group__label {
    display: block;
    font-size: calc(15 * var(--t));
    font-weight: var(--sheet-firm);
    line-height: var(--sheet-line);
  }

  .new-group__field {
    display: block;
    box-sizing: border-box;
    inline-size: 100%;
    min-block-size: 48px;
    padding: 0;
    overflow: hidden;
    border: 0;
    outline: 0;
    background: none;
    color: inherit;
    caret-color: currentcolor;
    font-family: inherit;
    font-size: calc(var(--_name, 32) * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
    resize: none;
    overflow-wrap: anywhere;
  }

  .new-group__field[data-step="1"] {
    --_name: 28;
  }

  .new-group__field[data-step="2"] {
    --_name: 24;
  }

  .new-group__field[data-step="3"] {
    --_name: 20;
  }

  .new-group__kinds {
    display: flex;
    flex-direction: column;
    margin-block-start: calc(-1 * var(--_over));
  }

  /* Each sheet lies on the one before, which goes on under its corners. */
  .new-group__kind {
    position: relative;
    box-sizing: border-box;
    min-inline-size: 0;
    padding: 0 var(--_side) calc(16 * var(--u) + var(--_over));
    border-block-start: 1.5px solid var(--_edge);
    border-start-start-radius: var(--_over);
    border-start-end-radius: var(--_over);
    cursor: pointer;
  }

  .new-group__kind + .new-group__kind {
    margin-block-start: calc(-1 * var(--_over));
  }

  .new-group__kind:last-child {
    padding-block-end: max(calc(20 * var(--u)), env(safe-area-inset-bottom));
  }

  .new-group__kind:not(.is-open):not(:last-child) {
    padding-block-end: var(--_over);
  }

  .new-group__choice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: calc(12 * var(--u));
    min-block-size: 62px;
    margin-inline: calc(-8 * var(--u));
    padding-inline: calc(8 * var(--u));
    border-radius: calc(16 * var(--u));
  }

  .new-group__kindname {
    font-size: calc(20 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
  }

  .new-group__radio {
    display: grid;
    flex: none;
    place-items: center;
    box-sizing: border-box;
    inline-size: 26px;
    block-size: 26px;
    border: 2px solid var(--_ink);
    border-radius: 50%;
    --_icon: 18px;
  }

  .is-open .new-group__radio {
    background-color: var(--_ink);
    color: var(--_f);
  }

  .new-group__hint {
    font-size: calc(15.5 * var(--t));
    font-weight: var(--sheet-plain);
    line-height: var(--sheet-line);
  }

  .new-group__submit {
    display: block;
    inline-size: calc(100% + 8 * var(--u));
    min-block-size: 56px;
    margin: calc(20 * var(--u)) calc(-4 * var(--u)) 0;
    padding: calc(8 * var(--u)) calc(20 * var(--u));
    border: 0;
    border-radius: calc(28 * var(--u));
    background-color: var(--_ink);
    color: var(--_f);
    font-family: inherit;
    font-size: calc(16 * var(--t));
    font-weight: var(--sheet-bold);
  }

  .new-group--busy {
    align-items: center;
    justify-content: center;
    padding: var(--_side);
    text-align: center;
    overflow-wrap: anywhere;
  }

  .new-group__cube {
    inline-size: min(300px, 70vw, 45vh);
    margin-block-end: calc(28 * var(--u));
    aspect-ratio: 1;
  }

  .new-group__made {
    max-inline-size: 100%;
    font-size: calc(29 * var(--t));
    font-weight: var(--sheet-bold);
    line-height: var(--sheet-line-tight);
  }

  .new-group__doing {
    margin-block-start: calc(12 * var(--u));
    color: var(--_quiet);
    font-size: calc(16 * var(--t));
    font-weight: var(--place-label);
  }

  /* From 700 wide the two kinds stand side by side. */
  @container (width >= 700px) {
    .new-group__head {
      min-block-size: calc(96 * var(--u));
      padding-inline: calc(36 * var(--u)) calc(20 * var(--u));
    }

    .new-group__title {
      flex: 1 1 auto;
      font-size: calc(32 * var(--t));
    }

    .new-group__close {
      order: 0;
    }

    .new-group__error,
    .new-group > .new-group__room {
      padding-inline: calc(36 * var(--u));
    }

    .new-group__tile {
      --_d: min(220px, 100cqb - 24px);
    }

    .new-group__name {
      padding: calc(24 * var(--u)) calc(36 * var(--u)) calc(16 * var(--u) + var(--_over));
    }

    .new-group__label {
      font-size: calc(17 * var(--t));
    }

    .new-group__field {
      --_name: 60;
    }

    .new-group__field[data-step="1"] {
      --_name: 48;
    }

    .new-group__field[data-step="2"] {
      --_name: 38;
    }

    .new-group__field[data-step="3"] {
      --_name: 30;
    }

    .new-group__kinds {
      flex-direction: row;
    }

    .new-group__kind {
      display: flex;
      flex: 332 1 0;
      flex-direction: column;
      min-block-size: calc(290 * var(--u));
      padding: calc(16 * var(--u)) calc(36 * var(--u)) calc(28 * var(--u));
    }

    .new-group__kind.is-open {
      flex-grow: 620;
    }

    .new-group__kind + .new-group__kind {
      margin-block-start: 0;
    }

    .new-group__kindname {
      font-size: calc(24 * var(--t));
    }

    .new-group__hint {
      font-size: calc(17 * var(--t));
    }

    .new-group__submit {
      inline-size: 100%;
      min-block-size: 60px;
      margin: auto 0 0;
    }
  }
}
</style>
