<script setup lang="ts">
/**
 * "Add my bot": pick where the bot may be added and what it may do; the
 * link rebuilds on every change (no Generate button) and is copied whole.
 * The key, places and permissions all sit after the `#`, so no server log
 * or referrer carries them. Permissions are grouped and summed up in plain
 * words beside the link.
 */
import { computed, ref } from "vue";
import { useCopy } from "@/composables/useCopy";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import Checkbox from "@/ui/m3/Checkbox.vue";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import Switch from "@/ui/m3/Switch.vue";
import { arrowBack, check, contentCopy } from "@/ui/icons/symbols";
import { BOT_PERMISSION_GROUPS, type BotPermission } from "@/features/bots/types";
import { INVITE_SCOPES, inviteLink, type AppBot, type InviteExpiry, type InviteScope } from "./types";

const props = defineProps<{ bot: AppBot; origin: string; inviteKey: string; requests: readonly BotPermission[] }>();
const emit = defineEmits<{ back: [] }>();
const { t } = useI18n();
const { copied, failed, copy } = useCopy();

const scopes = ref<InviteScope[]>(["group", "ker"]);
const perms = ref<BotPermission[]>(props.requests.filter((p) => p === "read" || p === "send"));
const expiry = ref<InviteExpiry>("h24");
const once = ref(true);
const expiries = computed(() => (["h1", "h24", "d7"] as const).map((v) => ({ value: v, label: t(`dev.keys.grace.${v}`) })));
const groups = computed(() =>
  (Object.keys(BOT_PERMISSION_GROUPS) as (keyof typeof BOT_PERMISSION_GROUPS)[])
    .map((id) => ({ id, permissions: BOT_PERMISSION_GROUPS[id].filter((p) => props.requests.includes(p)) }))
    .filter((g) => g.permissions.length > 0),
);
const link = computed(() => inviteLink(props.origin, props.bot.id, props.inviteKey, scopes.value, perms.value, expiry.value, once.value));
const ready = computed(() => scopes.value.length > 0 && perms.value.length > 0);
const toggle = <T,>(list: T[], value: T, on: boolean): T[] => (on ? [...list, value] : list.filter((v) => v !== value));
</script>

<template>
  <div class="portal-page invite" data-portal="invite">
    <Button class="app-detail__back" variant="text" :icon="arrowBack" @click="emit('back')">{{ props.bot.name }}</Button>
    <header class="portal-page__head">
      <h1 class="portal-page__title">{{ t("dev.invite.title", { bot: props.bot.name }) }}</h1>
      <p class="portal-page__lead">{{ t("dev.invite.lead") }}</p>
    </header>
    <div class="invite__layout">
      <div class="invite__steps">
        <fieldset class="invite__step">
          <legend class="portal-page__section">{{ t("dev.invite.places") }}</legend>
          <Checkbox v-for="s in INVITE_SCOPES" :key="s" :model-value="scopes.includes(s)" @update:model-value="scopes = toggle(scopes, s, $event)">{{ t(`dev.invite.scope.${s}`) }}</Checkbox>
        </fieldset>
        <fieldset v-for="g in groups" :key="g.id" class="invite__step">
          <legend class="portal-page__section">{{ t(`bots.flow.group.${g.id}`) }}</legend>
          <Checkbox v-for="p in g.permissions" :key="p" :model-value="perms.includes(p)" @update:model-value="perms = toggle(perms, p, $event)">{{ t(`dev.invite.perm.${p}`) }}</Checkbox>
        </fieldset>
        <fieldset class="invite__step">
          <legend class="portal-page__section">{{ t("dev.invite.expires") }}</legend>
          <ChoiceGroup v-model="expiry" :options="expiries" :label="t('dev.invite.expires')" />
          <Switch v-model="once" name="invite-once">{{ t("dev.invite.once") }}</Switch>
        </fieldset>
      </div>
      <aside class="invite__result" :aria-label="t('dev.invite.link')">
        <h2 class="portal-page__section">{{ t("dev.invite.summary", { bot: props.bot.name }) }}</h2>
        <ul class="invite__can">
          <li v-for="p in perms" :key="p">{{ t(`dev.invite.perm.${p}`) }}</li>
          <li class="invite__where">{{ t("dev.invite.in", { list: scopes.map((s) => t(`dev.invite.scope.${s}`)).join(", ") }) }}</li>
        </ul>
        <span class="portal-sheet__label">{{ t("dev.invite.link") }}</span>
        <code class="invite__link" data-invite-link>{{ link }}</code>
        <p class="portal-page__note">{{ t("dev.invite.fragment") }}</p>
        <Button :icon="copied ? check : contentCopy" :disabled="!ready" @click="copy(link)">{{ t("dev.invite.copy") }}</Button>
        <p class="m3-visually-hidden" aria-live="polite">{{ copied ? t("secrets.copied") : failed ? t("secrets.copyFailed") : "" }}</p>
      </aside>
    </div>
  </div>
</template>

<style>
@layer components {
  .invite__layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s-24);
  }

  .invite__steps {
    display: flex;
    flex-direction: column;
    gap: var(--s-24);
  }

  .invite__step {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-4);
    margin: 0;
    padding: 0;
    border: 0;
  }

  .invite__step > .m3-choice {
    align-self: stretch;
    max-inline-size: var(--gate-narrow);
  }

  .invite__step > legend {
    margin-block-end: var(--s-8);
    padding: 0;
  }

  .invite__result {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-12);
    padding: var(--s-24);
    border-radius: var(--r-extra-large);
    background-color: var(--c-surface-container);
  }

  .invite__can {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    margin: 0;
    padding-inline-start: var(--s-20);
  }

  .invite__where {
    color: var(--c-on-surface-variant);
  }

  .invite__link {
    box-sizing: border-box;
    inline-size: 100%;
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-medium);
    background-color: var(--c-surface-container-highest);
    font: var(--t-body-medium);
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--code-tracking);
    overflow-wrap: anywhere;
  }

  @media (width >= 840px) {
    .invite__layout {
      grid-template-columns: minmax(0, 1fr) calc(var(--s-64) * 5.5);
      align-items: start;
    }

    .invite__result {
      position: sticky;
      inset-block-start: 0;
    }
  }
}
</style>
