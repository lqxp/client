<script setup lang="ts">
/**
 * One page of the settings, "touche-le": one subject is open, the others wait
 * at the edges and open when pressed. A phone stacks them under the head, held
 * by one edge then the other; a wide window hangs them from the top edge or
 * stands them on the bottom one, and the page comes out of its line of the list.
 * One slot per subject, by id; `wait-<id>` draws what waits in place of its icon.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { arrowBack } from "@/ui/icons/symbols";
import type { Subject } from "./types";
import "./huge.css";

const props = withDefaults(defineProps<{ page: string; title: string; sheet: string; subjects: readonly Subject[]; fill?: boolean }>(), { fill: false });
const open = defineModel<string>("open", { required: true });
const emit = defineEmits<{ back: [] }>();
const { t } = useI18n();

const query = typeof matchMedia === "function" ? matchMedia("(width >= 840px)") : null;
const wide = ref(query?.matches ?? false);
const root = useTemplateRef<HTMLElement>("root");

const waiting = (edge: Subject["edge"]) => props.subjects.filter((s) => s.id !== open.value && s.edge === edge);
const groups = computed(() => (wide.value ? [waiting("top"), props.subjects.filter((s) => s.id === open.value), waiting("bottom")] : [props.subjects]));
const hold = (s: Subject) => (props.subjects.indexOf(s) % 2 ? "start" : "end");
const colour = (s: Subject) => (s.id !== open.value ? s.sheet : wide.value ? props.sheet : (s.opened ?? s.sheet));

async function choose(id: string): Promise<void> {
  open.value = id;
  await nextTick();
  const page = root.value?.querySelector<HTMLElement>(".huge__page");
  page?.focus({ preventScroll: true });
  if (!wide.value) page?.scrollIntoView({ block: "nearest" });
}

/** A short page stands beside its line; the line always meets a straight side of it. */
function place(): void {
  const box = root.value;
  const page = box?.querySelector<HTMLElement>(".huge__page");
  if (!box || !page) return;
  if (!wide.value) return page.removeAttribute("style");
  const line = document.querySelector("[data-settings-section].is-open")?.getBoundingClientRect();
  const frame = box.getBoundingClientRect();
  const high = page.offsetHeight;
  const room = (edge: "top" | "bottom") => (waiting(edge).length ? 88 : 0);
  const from = line ? line.top - frame.top : 0;
  const to = line ? line.bottom - frame.top : 0;
  let top = Math.max(room("top"), Math.min((from + to - high) / 2, frame.height - room("bottom") - high));
  if (props.fill) top = room("top");
  page.style.setProperty("--_y", `${Math.round(top)}px`);
  const meets = to > top && from < top + high;
  page.style.setProperty("--_tl", meets && from < top + 36 ? "0px" : "24px");
  page.style.setProperty("--_bl", meets && to > top + high - 36 ? "0px" : "24px");
}

let sizes: ResizeObserver | undefined;
function watchSizes(): void {
  sizes?.disconnect();
  const page = root.value?.querySelector(".huge__page");
  if (root.value) sizes?.observe(root.value);
  if (page) sizes?.observe(page);
  place();
}
const turned = (): void => void (wide.value = query?.matches ?? false);
onMounted(() => {
  sizes = new ResizeObserver(place);
  query?.addEventListener("change", turned);
  // The list scrolls beside the page.
  document.addEventListener("scroll", place, { capture: true, passive: true });
  watchSizes();
});
watch([open, wide], watchSizes, { flush: "post" });
onBeforeUnmount(() => {
  sizes?.disconnect();
  query?.removeEventListener("change", turned);
  document.removeEventListener("scroll", place, { capture: true });
});
</script>

<template>
  <div ref="root" class="huge" :class="{ 'is-wide': wide, 'is-fill': fill }" :data-settings-page="page">
    <header class="huge__head" :data-sheet="sheet">
      <IconButton class="huge__back" :icon="arrowBack" :label="t('shell.back')" @click="emit('back')" />
      <h2 class="huge__title">{{ title }}</h2>
    </header>
    <div v-for="(group, n) in groups" :key="n" class="huge__group">
      <section v-for="s in group" :key="s.id" class="huge__one" :class="{ 'is-open': s.id === open }" :data-hold="hold(s)" :data-edge="s.id === open ? undefined : s.edge" :data-sheet="colour(s)">
        <div v-if="s.id === open" class="huge__page" tabindex="-1" role="group" :aria-label="s.label"><slot :name="s.id" /></div>
        <button v-else type="button" class="huge__wait m3-interactive" aria-expanded="false" :data-subject="s.id" @click="choose(s.id)">
          <slot :name="`wait-${s.id}`"><MaterialSymbol v-if="s.icon" class="m3-icon" :icon="s.icon" /></slot>
          <span class="huge__label">{{ s.label }}</span>
        </button>
      </section>
    </div>
  </div>
</template>
