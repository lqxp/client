<script setup lang="ts">
/**
 * Danger zone: deleting the app, apart from everything else and last. The
 * sheet says what goes and only deletes once the app's name is typed.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import TextField from "@/ui/m3/TextField.vue";
import { USER_BUCKET_KEYS, type DevApp } from "./types";

const props = withDefaults(defineProps<{ app: DevApp; confirming?: boolean }>(), { confirming: false });
const emit = defineEmits<{ delete: [] }>();
const { t } = useI18n();
const asking = ref(props.confirming);
const typed = ref("");
const matches = computed(() => typed.value.trim() === props.app.name);

function confirm(): void {
  if (!matches.value) return;
  emit("delete");
  asking.value = false;
}
</script>

<template>
  <section class="portal-danger" aria-labelledby="danger-title">
    <h2 id="danger-title" class="portal-page__section">{{ t("dev.tabs.danger") }}</h2>
    <div class="portal-danger__row">
      <div>
        <strong>{{ t("dev.detail.delete") }}</strong>
        <p class="portal-page__note">{{ t("dev.detail.deleteHint", { app: app.name }) }}</p>
      </div>
      <Button variant="danger-tonal" @click="asking = true">{{ t("dev.detail.delete") }}</Button>
    </div>
  </section>

  <Sheet :open="asking" :title="t('dev.detail.deleteTitle', { app: app.name })" role="alertdialog" @close="asking = false">
    <div class="portal-sheet">
      <ul class="portal-sheet__goes">
        <li>{{ t("dev.danger.signins", { users: t(`dev.users.${USER_BUCKET_KEYS[app.users]}`) }) }}</li>
        <li v-if="app.bot">{{ t("dev.danger.bot", { bot: app.bot.name, count: String(app.bot.places) }) }}</li>
        <li>{{ t("dev.danger.keys") }}</li>
      </ul>
      <TextField v-model="typed" :label="t('dev.danger.type', { app: app.name })" :counter="false" autocomplete="off" spellcheck="false" />
    </div>
    <template #actions>
      <Button variant="text" @click="asking = false">{{ t("oauth.cancel") }}</Button>
      <Button variant="danger" :disabled="!matches" @click="confirm">{{ t("dev.detail.delete") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .portal-danger {
    display: flex;
    flex-direction: column;
    gap: var(--s-16);
    padding: var(--s-24);
    border: var(--card-outline) solid var(--c-error);
    border-radius: var(--r-extra-large);
  }

  .portal-danger__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-12) var(--s-16);
  }

  .portal-danger__row p {
    margin: var(--s-4) 0 0;
  }

  .portal-sheet__goes {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    margin: 0;
    padding-inline-start: var(--s-20);
  }
}
</style>
