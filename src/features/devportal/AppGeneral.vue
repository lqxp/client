<script setup lang="ts">
/** General: how the app introduces itself on the consent sheet. Save and Discard appear only once something changed. */
import { computed, reactive } from "vue";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import TextField from "@/ui/m3/TextField.vue";
import { upload } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import { dateFormat } from "@/utils/intl";
import type { DevApp } from "./types";

const props = defineProps<{ app: DevApp }>();
const emit = defineEmits<{ save: [fields: { name: string; description: string; privacyUrl: string; termsUrl: string }]; pickIcon: [] }>();
const { t, locale } = useI18n();
const start = () => ({ name: props.app.name, description: props.app.description, privacyUrl: props.app.privacyUrl, termsUrl: props.app.termsUrl });
const form = reactive(start());
const dirty = computed(() => JSON.stringify(form) !== JSON.stringify(start()));
const created = computed(() => dateFormat(locale.value, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(props.app.createdDay * 86_400_000));
</script>

<template>
  <section class="portal-section" aria-labelledby="app-profile">
    <h2 id="app-profile" class="portal-page__section">{{ t("dev.general.profile") }}</h2>
    <div class="portal-icon-row">
      <Avatar :name="form.name || '?'" :src="app.iconSrc" :accent="accentFor(app.id)" size="xl" square />
      <div class="portal-icon-row__text">
        <Button variant="outlined" :icon="upload" @click="emit('pickIcon')">{{ t("dev.general.upload") }}</Button>
        <p class="portal-page__note">{{ t("dev.general.iconHint") }}</p>
      </div>
    </div>
    <TextField v-model="form.name" :label="t('dev.register.name')" :supporting="t('dev.register.nameHint')" :maxlength="64" required />
    <TextField v-model="form.description" :label="t('dev.general.description')" :supporting="t('dev.general.descriptionHint')" :maxlength="200" :rows="3" />
  </section>
  <section class="portal-section" aria-labelledby="app-links">
    <h2 id="app-links" class="portal-page__section">{{ t("dev.general.links") }}</h2>
    <TextField v-model="form.privacyUrl" type="url" :label="t('dev.general.privacy')" :counter="false" />
    <TextField v-model="form.termsUrl" type="url" :label="t('dev.general.terms')" :counter="false" />
  </section>
  <section class="portal-section" aria-labelledby="app-facts">
    <h2 id="app-facts" class="portal-page__section">{{ t("dev.general.facts") }}</h2>
    <dl class="portal-facts">
      <dt>{{ t("dev.general.clientId") }}</dt>
      <dd><code>{{ app.clientId }}</code></dd>
      <dt>{{ t("dev.general.created") }}</dt>
      <dd>{{ created }}</dd>
    </dl>
  </section>
  <div v-if="dirty" class="portal-savebar" role="region" :aria-label="t('dev.general.unsaved')">
    <span>{{ t("dev.general.unsaved") }}</span>
    <Button variant="text" @click="Object.assign(form, start())">{{ t("dev.general.discard") }}</Button>
    <Button @click="emit('save', { ...form })">{{ t("dev.general.save") }}</Button>
  </div>
</template>
