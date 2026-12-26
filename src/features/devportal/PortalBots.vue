<script setup lang="ts">
/** My bots: a list (bots are run, not browsed), each with its app, where it is, and its invite link. */
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import BadgeList from "@/ui/BadgeList.vue";
import Button from "@/ui/m3/Button.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add, link, menuBook, smartToy } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import { botBadges } from "@/features/bots/types";
import type { AppBot } from "./types";

defineProps<{ bots: readonly { readonly bot: AppBot; readonly app: string }[] }>();
const emit = defineEmits<{ create: []; invite: [id: string]; docs: [] }>();
const { t } = useI18n();
</script>

<template>
  <div class="portal-page" data-portal="bots">
    <header class="portal-page__bar">
      <h1 class="portal-page__title">{{ t("bots.mine.title") }}</h1>
      <Button v-if="bots.length" :icon="add" @click="emit('create')">{{ t("dev.bots.new") }}</Button>
    </header>
    <ul v-if="bots.length" class="portal-rows">
      <li v-for="{ bot, app } in bots" :key="bot.id" class="portal-rows__row" :data-bot="bot.id">
        <Avatar :name="bot.name" :src="bot.avatarSrc" :accent="accentFor(bot.id)" size="md" />
        <div class="portal-rows__text">
          <strong class="portal-rows__name">{{ bot.name }} <span class="portal-rows__handle">{{ bot.handle }}</span></strong>
          <span>{{ t("dev.bots.of", { app }) }} · {{ t("bots.mine.places", { count: String(bot.places) }) }}</span>
          <BadgeList :badges="botBadges(bot.certified)" :label="t('bots.kind')" />
        </div>
        <Button variant="tonal" :icon="link" :aria-label="t('dev.bots.inviteNamed', { bot: bot.name })" @click="emit('invite', bot.id)">{{ t("dev.bots.invite") }}</Button>
      </li>
    </ul>
    <div v-else class="portal-empty" data-empty="bots">
      <MaterialSymbol class="m3-icon portal-empty__mark" :icon="smartToy" />
      <h2 class="portal-empty__title">{{ t("dev.bots.emptyTitle") }}</h2>
      <p class="portal-empty__body">{{ t("dev.bots.emptyBody") }}</p>
      <div class="portal-empty__actions">
        <Button :icon="add" @click="emit('create')">{{ t("bots.mine.create") }}</Button>
        <Button variant="text" :icon="menuBook" @click="emit('docs')">{{ t("dev.bots.quickstart") }}</Button>
      </div>
    </div>
  </div>
</template>
