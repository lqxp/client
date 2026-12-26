<script setup lang="ts">
/**
 * Selective disclosure (design preview, SD-JWT): the app asks for a
 * proof such as "member of an organisation". The sheet lists exactly what
 * leaves and what stays hidden; the name is a separate switch, off.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import "./oauth.css";
import Button from "@/ui/m3/Button.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Switch from "@/ui/m3/Switch.vue";
import { badge, verifiedUser } from "@/ui/icons/symbols";
import OAuthAppRow from "./OAuthAppRow.vue";
import type { OAuthAccount, OAuthApp } from "./types";

const props = defineProps<{ app: OAuthApp; account: OAuthAccount; organisation: string }>();
const emit = defineEmits<{ allow: [withName: boolean]; deny: [] }>();
const { t } = useI18n();
const proof = ref(true);
const name = ref(false);
const leaves = computed(() => [proof.value ? t("oauth.disclosure.proof", { org: props.organisation }) : "", name.value ? t("oauth.claim.name") : ""].filter(Boolean));
const hidden = computed(() => [name.value ? "" : t("oauth.claim.name"), t("oauth.disclosure.who"), t("oauth.disclosure.others")].filter(Boolean));
</script>

<template>
  <Sheet :open="true" :title="t('oauth.disclosure.title', { app: props.app.name })" detent="half" data-oauth="disclosure" @close="emit('deny')">
    <div class="oauth-sheet">
      <OAuthAppRow :app="props.app" />
      <p class="oauth-sheet__lead">{{ t("oauth.disclosure.lead", { app: props.app.name, org: props.organisation }) }}</p>
      <List segmented :label="t('oauth.consent.choose')">
        <ListItem :headline="t('oauth.disclosure.proof', { org: props.organisation })" :supporting="t('oauth.disclosure.proofHint')" :icon="verifiedUser" tone="primary">
          <template #trailing><Switch v-model="proof" name="disclose-proof"><span class="m3-visually-hidden">{{ t("oauth.disclosure.proof", { org: props.organisation }) }}</span></Switch></template>
        </ListItem>
        <ListItem :headline="t('oauth.claim.name')" :supporting="props.account.name" :icon="badge">
          <template #trailing><Switch v-model="name" name="disclose-name"><span class="m3-visually-hidden">{{ t("oauth.consent.share", { field: t("oauth.claim.name") }) }}</span></Switch></template>
        </ListItem>
      </List>
      <div class="oauth-disclose">
        <section aria-labelledby="disclose-leaves">
          <h3 id="disclose-leaves" class="oauth-disclose__title">{{ t("oauth.disclosure.leaves") }}</h3>
          <ul><li v-for="x in leaves" :key="x">{{ x }}</li><li v-if="!leaves.length">{{ t("oauth.disclosure.nothing") }}</li></ul>
        </section>
        <section aria-labelledby="disclose-hidden">
          <h3 id="disclose-hidden" class="oauth-disclose__title">{{ t("oauth.disclosure.stays") }}</h3>
          <ul><li v-for="x in hidden" :key="x">{{ x }}</li></ul>
        </section>
      </div>
    </div>
    <template #actions>
      <Button variant="text" @click="emit('deny')">{{ t("oauth.consent.deny") }}</Button>
      <Button size="m" :disabled="!leaves.length" @click="emit('allow', name)">{{ t("oauth.consent.allow") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .oauth-disclose {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(var(--s-64) * 3)), 1fr));
    gap: var(--s-12);
  }

  .oauth-disclose section {
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-large);
    background-color: var(--c-surface-container-high);
    font: var(--t-body-medium);
  }

  .oauth-disclose ul {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    margin: 0;
    padding-inline-start: var(--s-20);
  }

  .oauth-disclose__title {
    margin: 0 0 var(--s-8);
    font: var(--t-title-small);
  }
}
</style>
