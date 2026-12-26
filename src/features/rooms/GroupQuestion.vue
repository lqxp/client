<script setup lang="ts">
/**
 * A question of the group's page: a sheet from the bottom edge in the
 * group's colour, with the act's name on its main button. Refused, the
 * whole sheet turns red, says why, and the same button tries again.
 */
import { computed, watch, ref, type VNode } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import Sheet from "@/ui/m3/Sheet.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { error as errorSymbol } from "@/ui/icons/symbols";

const props = defineProps<{ open: boolean; title: string; body: string; act: string; run: () => Promise<void>; tint: Record<string, string>; yes?: string }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const error = ref("");
const busy = ref(false);
watch(() => props.open, (open) => open && (error.value = ""));
const title = computed(() => error.value || props.title);

async function go(): Promise<void> {
  busy.value = true;
  try {
    await props.run();
    emit("close");
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Sheet :open="open" :title="title" bare-head role="alertdialog" class="group-question" :data-sheet="error ? 'red' : 'chat'" :style="tint" data-group-question @close="emit('close')">
    <p v-if="error" class="group-question__mark" role="alert"><MaterialSymbol class="m3-icon" :icon="errorSymbol" /><span class="m3-visually-hidden">{{ error }}</span></p>
    <slot v-else />
    <h2 class="group-question__title" aria-hidden="true">{{ title }}</h2>
    <p class="group-question__body" data-member-confirm>{{ body }}</p>
    <div class="group-pair">
      <button type="button" class="huge-button m3-interactive" :aria-disabled="busy || undefined" data-question-no @vue:mounted="(node: VNode) => (node.el as HTMLElement).focus()" @click="emit('close')">{{ t("shell.cancel") }}</button>
      <button type="button" class="huge-button is-main m3-interactive" :disabled="busy" v-bind="yes ? { [yes]: '' } : {}" @click="go">{{ act }}</button>
    </div>
  </Sheet>
</template>
