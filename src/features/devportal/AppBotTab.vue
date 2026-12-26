<script setup lang="ts">
/** Bot: the app's bot, or the way to add one; and the invite link generator for it. */
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import BadgeList from "@/ui/BadgeList.vue";
import Button from "@/ui/m3/Button.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add, link, smartToy } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import { botBadges } from "@/features/bots/types";
import type { DevApp } from "./types";

defineProps<{ app: DevApp }>();
const emit = defineEmits<{ addBot: []; invite: [] }>();
const { t } = useI18n();
</script>

<template>
  <section v-if="app.bot" class="portal-section" aria-labelledby="app-bot">
    <h2 id="app-bot" class="portal-page__section">{{ t("dev.botTab.title") }}</h2>
    <div class="portal-bot">
      <Avatar :name="app.bot.name" :src="app.bot.avatarSrc" :accent="accentFor(app.bot.id)" size="lg" />
      <div class="portal-bot__text">
        <strong class="portal-bot__name">{{ app.bot.name }}</strong>
        <span class="portal-page__note">{{ app.bot.handle }} · {{ t("bots.mine.places", { count: String(app.bot.places) }) }}</span>
        <BadgeList :badges="botBadges(app.bot.certified)" :label="t('bots.kind')" />
      </div>
    </div>
    <p class="portal-page__lead">{{ t("dev.botTab.inviteLead") }}</p>
    <Button class="portal-start" :icon="link" @click="emit('invite')">{{ t("dev.botTab.invite") }}</Button>
  </section>
  <div v-else class="portal-empty">
    <MaterialSymbol class="m3-icon portal-empty__mark" :icon="smartToy" />
    <h2 class="portal-empty__title">{{ t("dev.botTab.none") }}</h2>
    <p class="portal-empty__body">{{ t("dev.botTab.noneBody") }}</p>
    <Button :icon="add" @click="emit('addBot')">{{ t("dev.botTab.add") }}</Button>
  </div>
</template>
