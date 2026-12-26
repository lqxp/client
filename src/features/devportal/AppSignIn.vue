<script setup lang="ts">
/**
 * Sign-in: whether the app may start "Sign in with QxChat", its redirect
 * URIs (checked here with the server's rules: matched exactly, https,
 * loopback http or the app's reverse-DNS scheme), the scopes it may ask
 * for, its client type and its ID token signature, and the two URLs a
 * client library reads.
 */
import { computed, reactive } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import Checkbox from "@/ui/m3/Checkbox.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import SelectableCards from "@/ui/m3/SelectableCards.vue";
import Switch from "@/ui/m3/Switch.vue";
import TextField from "@/ui/m3/TextField.vue";
import { add, close } from "@/ui/icons/symbols";
import { redirectProblem, type ClientType, type DevApp, type SignatureAlg } from "./types";

const MAX_REDIRECTS = 10;
const props = defineProps<{ app: DevApp; issuer: string }>();
const { t } = useI18n();

const form = reactive({ on: props.app.signIn, redirects: [...props.app.redirects], profile: props.app.profile, type: props.app.type, alg: props.app.alg });
const problem = (uri: string): string => {
  const p = uri ? redirectProblem(uri) : null;
  return p ? t(`dev.register.problem.${p}`) : "";
};
const types = computed(() => (["public", "confidential"] as const).map((v) => ({ value: v, label: t(`dev.type.${v}.label`), description: t(`dev.type.${v}.hint`) })));
const algs = computed(() => (["RS256", "ML-DSA-65"] as const).map((v) => ({ value: v, label: v, description: t(`dev.alg.${v === "RS256" ? "rs256" : "mldsa"}`) })));
const type = computed<ClientType>({ get: () => form.type, set: (v) => (form.type = v) });
const alg = computed<SignatureAlg>({ get: () => form.alg, set: (v) => (form.alg = v) });
</script>

<template>
  <section class="portal-section" aria-labelledby="signin-on">
    <h2 id="signin-on" class="portal-page__section">{{ t("dev.signinTab.title") }}</h2>
    <List segmented :label="t('dev.signinTab.title')">
      <ListItem :headline="t('dev.signinTab.enabled')" :supporting="t('dev.signinTab.enabledHint')">
        <template #trailing><Switch v-model="form.on" name="signin-on"><span class="m3-visually-hidden">{{ t("dev.signinTab.enabled") }}</span></Switch></template>
      </ListItem>
    </List>
  </section>

  <section class="portal-section" aria-labelledby="signin-redirects">
    <h2 id="signin-redirects" class="portal-page__section">{{ t("dev.register.redirects") }}</h2>
    <ul class="register__rules">
      <li>{{ t("dev.register.ruleHttps") }}</li>
      <li>{{ t("dev.register.ruleLoopback") }}</li>
      <li>{{ t("dev.register.ruleScheme") }}</li>
      <li>{{ t("dev.register.ruleExact") }}</li>
    </ul>
    <ol class="register__redirects">
      <li v-for="(_, i) in form.redirects" :key="i" class="register__redirect">
        <TextField :model-value="form.redirects[i] ?? ''" type="url" :label="t('dev.register.redirect', { n: String(i + 1) })" :error="problem(form.redirects[i] ?? '')" :counter="false" spellcheck="false" @update:model-value="form.redirects[i] = $event" />
        <IconButton :icon="close" :label="t('dev.register.removeRedirect', { n: String(i + 1) })" :disabled="form.redirects.length === 1" @click="form.redirects.splice(i, 1)" />
      </li>
    </ol>
    <Button class="portal-start" variant="outlined" :icon="add" :disabled="form.redirects.length >= MAX_REDIRECTS" @click="form.redirects.push('')">{{ t("dev.register.addRedirect") }}</Button>
  </section>

  <section class="portal-section" aria-labelledby="signin-scopes">
    <h2 id="signin-scopes" class="portal-page__section">{{ t("dev.register.scopes") }}</h2>
    <Checkbox :model-value="true" disabled><span class="register__scope"><code>openid</code> {{ t("dev.register.openid") }}</span></Checkbox>
    <Checkbox v-model="form.profile"><span class="register__scope"><code>profile</code> {{ t("dev.register.profile") }}</span></Checkbox>
    <p class="portal-page__note">{{ t("dev.register.scopesNote") }}</p>
  </section>

  <section class="portal-section" aria-labelledby="signin-type">
    <h2 id="signin-type" class="portal-page__section">{{ t("dev.register.type") }}</h2>
    <SelectableCards v-model="type" :options="types" :label="t('dev.register.type')" />
  </section>

  <section class="portal-section" aria-labelledby="signin-alg">
    <h2 id="signin-alg" class="portal-page__section">{{ t("dev.register.alg") }}</h2>
    <SelectableCards v-model="alg" :options="algs" :label="t('dev.register.alg')" />
  </section>

  <section class="portal-section" aria-labelledby="signin-urls">
    <h2 id="signin-urls" class="portal-page__section">{{ t("dev.home.endpoints") }}</h2>
    <dl class="portal-facts">
      <dt>{{ t("dev.home.discovery") }}</dt>
      <dd><code>{{ issuer }}/.well-known/openid-configuration</code></dd>
      <dt>{{ t("dev.home.jwks") }}</dt>
      <dd><code>{{ issuer }}/oauth2/jwks</code></dd>
    </dl>
  </section>
</template>

<style>
@layer components {
  .register__rules {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    margin: 0;
    padding-inline-start: var(--s-20);
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .register__redirects {
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .register__redirect {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
    gap: var(--s-8);
  }

  .register__scope code {
    font-weight: var(--t-label-large-weight-emphasized);
    letter-spacing: var(--code-tracking);
  }
}
</style>
