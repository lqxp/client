<script setup lang="ts">
/** A new app needs only a name; the rest is set on its tabs afterwards. */
import { ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import TextField from "@/ui/m3/TextField.vue";

const props = withDefaults(defineProps<{ open: boolean; initial?: string; busy?: boolean }>(), { initial: "", busy: false });
const emit = defineEmits<{ create: [name: string]; close: [] }>();
const { t } = useI18n();
const name = ref(props.initial);

function submit(): void {
  if (name.value.trim() && !props.busy) emit("create", name.value.trim());
}
</script>

<template>
  <Sheet :open="props.open" :title="t('dev.apps.new')" @close="emit('close')">
    <form class="portal-sheet" @submit.prevent="submit">
      <TextField v-model="name" :label="t('dev.register.name')" :supporting="t('dev.newApp.hint')" :maxlength="64" required />
    </form>
    <template #actions>
      <Button variant="text" @click="emit('close')">{{ t("oauth.cancel") }}</Button>
      <Button :disabled="props.busy || !name.trim()" @click="submit">{{ t("dev.newApp.create") }}</Button>
    </template>
  </Sheet>
</template>
