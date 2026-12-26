<script setup lang="ts">
/**
 * What the app gets. The app-specific ID always goes (it is what signing in
 * means); each profile field is its own switch, off until the person turns
 * it on, with the value it would send shown beside it. Contacts, messages
 * and groups are not on offer at all.
 */
import { computed, reactive } from "vue";
import { useI18n } from "@/composables/useI18n";
import "./oauth.css";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Switch from "@/ui/m3/Switch.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { badge, block, key, recordVoiceOver, verifiedUser } from "@/ui/icons/symbols";
import OAuthAppRow from "./OAuthAppRow.vue";
import { PROFILE_CLAIMS, type ProfileClaim } from "./api";
import type { OAuthAccount, OAuthApp, RegistryEntry } from "./types";

const ICONS = { name: badge, picture: undefined, pronouns: recordVoiceOver } as const;
const props = withDefaults(defineProps<{ app: OAuthApp; account: OAuthAccount; profile: boolean; chosen?: readonly ProfileClaim[]; registry?: RegistryEntry | null; busy?: boolean }>(), { chosen: () => [], registry: null, busy: false });
const emit = defineEmits<{ allow: [claims: ProfileClaim[]]; deny: [] }>();
const { t } = useI18n();

const picked = reactive<Record<ProfileClaim, boolean>>({ name: false, picture: false, pronouns: false });
for (const claim of props.chosen) picked[claim] = true;

const values = computed<Record<ProfileClaim, string>>(() => ({
  name: props.account.name,
  picture: props.account.avatarSrc ? t("oauth.consent.yourPicture") : t("oauth.consent.initials"),
  pronouns: props.account.pronouns || t("oauth.consent.notSet"),
}));
const claims = computed(() => PROFILE_CLAIMS.filter((c) => picked[c]));
const summary = computed(() => (claims.value.length ? t("oauth.consent.allowSome", { count: String(claims.value.length) }) : t("oauth.consent.allowIdOnly")));
</script>

<template>
  <Sheet :open="true" :title="t('oauth.consent.title', { app: props.app.name })" detent="full" data-oauth="consent" @close="emit('deny')">
    <div class="oauth-sheet">
    <p class="oauth-sheet__lead">{{ t("oauth.consent.lead") }}</p>
    <OAuthAppRow :app="props.app" />
    <details v-if="props.registry" class="oauth-registry" data-registry>
      <summary class="oauth-registry__line m3-ring"><MaterialSymbol class="m3-icon" :icon="verifiedUser" /><span class="oauth-registry__text">{{ t("oauth.registry.listed", { since: props.registry.since, count: String(props.registry.witnesses) }) }} <span class="oauth-registry__what">{{ t("oauth.registry.what") }}</span></span></summary>
      <p>{{ t("oauth.registry.means") }}</p>
    </details>
    <p class="oauth-never"><MaterialSymbol class="m3-icon" :icon="block" /><span>{{ t("oauth.consent.never", { app: props.app.name }) }}</span></p>

    <section class="oauth-scopes" aria-labelledby="oauth-always">
      <h2 id="oauth-always" class="oauth-scopes__title">{{ t("oauth.consent.always") }}</h2>
      <List segmented in-pane :label="t('oauth.consent.always')">
        <ListItem :headline="t('oauth.consent.id')" :supporting="t('oauth.consent.idHint')" :icon="key" tone="primary" />
      </List>
    </section>

    <section v-if="props.profile" class="oauth-scopes" aria-labelledby="oauth-choose">
      <h2 id="oauth-choose" class="oauth-scopes__title">{{ t("oauth.consent.choose") }}</h2>
      <List segmented in-pane :label="t('oauth.consent.choose')">
        <ListItem v-for="claim in PROFILE_CLAIMS" :key="claim" :headline="t(`oauth.claim.${claim}`)" :supporting="values[claim]" :icon="ICONS[claim]" :data-claim="claim">
          <template v-if="claim === 'picture'" #leading><Avatar :name="props.account.name" :src="props.account.avatarSrc" :accent="props.account.accent" size="md" /></template>
          <template #trailing>
            <Switch v-model="picked[claim]" :name="`claim-${claim}`" :disabled="props.busy || (claim === 'pronouns' && !props.account.pronouns)">
              <span class="m3-visually-hidden">{{ t("oauth.consent.share", { field: t(`oauth.claim.${claim}`) }) }}</span>
            </Switch>
          </template>
        </ListItem>
      </List>
    </section>


    <p class="oauth-sheet__hint" aria-live="polite">{{ summary }}</p>
    </div>
    <template #actions>
      <Button variant="text" :disabled="props.busy" @click="emit('deny')">{{ t("oauth.consent.deny") }}</Button>
      <Button size="m" :disabled="props.busy" @click="emit('allow', claims)">{{ t("oauth.consent.allow") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .oauth-scopes {
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
  }

  .oauth-scopes__title {
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-label-large);
  }

  .oauth-registry {
    padding: var(--s-4) var(--s-16) var(--s-12);
    border-radius: var(--r-large);
    background-color: var(--c-surface-container-high);
    font: var(--t-body-medium);
  }

  .oauth-registry__line {
    display: flex;
    align-items: center;
    gap: var(--s-12);
    min-block-size: var(--target-min);
    cursor: pointer;
  }

  .oauth-registry__line .m3-icon {
    flex: none;
    color: var(--c-primary);
  }

  .oauth-registry__what {
    color: var(--c-primary);
    font: var(--t-label-large);
    white-space: nowrap;
  }

  .oauth-registry p {
    margin: 0;
    padding-inline-start: var(--s-40);
    color: var(--c-on-surface-variant);
  }

  .oauth-never {
    display: flex;
    align-items: flex-start;
    gap: var(--s-12);
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-large);
    background-color: var(--c-success-container);
    color: var(--c-on-success-container);
  }
}
</style>
