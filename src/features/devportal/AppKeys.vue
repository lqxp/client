<script setup lang="ts">
/**
 * Keys: the app's secrets by their last characters only, the URLs a
 * client verifies tokens with, and rotation. Rotating asks how long the
 * old secret keeps working, so a running server can switch without
 * downtime; the new one is then shown once.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import { dateFormat } from "@/utils/intl";
import type { AppKey, DevApp, Grace } from "./types";

const props = withDefaults(defineProps<{ app: DevApp; issuer: string; nowDay: number; rotating?: AppKey | null }>(), { rotating: null });
const emit = defineEmits<{ rotate: [id: string, grace: Grace] }>();
const { t, locale } = useI18n();
const asking = ref<AppKey | null>(props.rotating);
const grace = ref<Grace>("h24");
const graces = computed(() => (["now", "h1", "h24", "d7"] as const).map((v) => ({ value: v, label: t(`dev.keys.grace.${v}`) })));
const day = (d: number): string => dateFormat(locale.value, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d * 86_400_000);

function confirm(): void {
  if (asking.value) emit("rotate", asking.value.id, grace.value);
  asking.value = null;
}
</script>

<template>
  <section class="portal-section" aria-labelledby="keys-list">
    <h2 id="keys-list" class="portal-page__section">{{ t("dev.keys.title") }}</h2>
    <p class="portal-page__note">{{ t("dev.keys.lead") }}</p>
    <ul class="portal-keys">
      <li v-for="key in app.keys" :key="key.id" class="portal-keys__row" :data-key="key.kind">
        <div class="portal-keys__text">
          <strong>{{ t(`dev.keys.kind.${key.kind}`) }}</strong>
          <span class="portal-keys__end"><code>•••• {{ key.end }}</code> · {{ t("dev.keys.created", { day: day(key.createdDay) }) }}</span>
        </div>
        <Button variant="tonal" :aria-label="t('dev.keys.rotateNamed', { key: t(`dev.keys.kind.${key.kind}`) })" @click="asking = key">{{ t("dev.keys.rotate") }}</Button>
      </li>
    </ul>
  </section>
  <section class="portal-section" aria-labelledby="keys-verify">
    <h2 id="keys-verify" class="portal-page__section">{{ t("dev.keys.verify") }}</h2>
    <dl class="portal-facts">
      <dt>{{ t("dev.home.jwks") }}</dt>
      <dd><code>{{ issuer }}/oauth2/jwks</code></dd>
      <dt>{{ t("dev.detail.alg") }}</dt>
      <dd>{{ app.alg }}</dd>
    </dl>
  </section>

  <Sheet :open="asking !== null" :title="t('dev.keys.rotateTitle', { key: asking ? t(`dev.keys.kind.${asking.kind}`) : '' })" role="alertdialog" @close="asking = null">
    <div class="portal-sheet">
      <p>{{ t("dev.keys.rotateBody") }}</p>
      <span class="portal-sheet__label">{{ t("dev.keys.grace.label") }}</span>
      <ChoiceGroup v-model="grace" :options="graces" :label="t('dev.keys.grace.label')" />
    </div>
    <template #actions>
      <Button variant="text" @click="asking = null">{{ t("oauth.cancel") }}</Button>
      <Button @click="confirm">{{ t("dev.keys.rotate") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .portal-keys {
    display: flex;
    flex-direction: column;
    gap: var(--list-segmented-gap);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .portal-keys__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-8) var(--s-16);
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-extra-small);
    background-color: var(--c-surface-container);
  }

  .portal-keys__row:first-child {
    border-start-start-radius: var(--r-large-increased);
    border-start-end-radius: var(--r-large-increased);
  }

  .portal-keys__row:last-child {
    border-end-start-radius: var(--r-large-increased);
    border-end-end-radius: var(--r-large-increased);
  }

  .portal-keys__text {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--s-2);
    font: var(--t-body-large);
  }

  .portal-keys__end {
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .portal-keys__end code {
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--code-tracking);
  }
}
</style>
