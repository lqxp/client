<script setup lang="ts">
/** Settings → My bots: the bots this account runs, and the way to make one. */
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import { add } from "@/ui/icons/symbols";
import { badgeLabel } from "@/config/badges";
import { botBadges, type BotSummary } from "./types";

defineProps<{ bots: readonly BotSummary[] }>();
const emit = defineEmits<{ create: []; open: [id: string] }>();
const { t } = useI18n();
</script>

<template>
  <div class="settings-pane__body" data-my-bots>
    <div class="settings-pane__head">
      <h2 class="settings-pane__title">{{ t("bots.mine.title") }}</h2>
      <Button variant="tonal" :icon="add" @click="emit('create')">{{ t("bots.mine.create") }}</Button>
    </div>
    <p class="settings-block__hint">{{ t("bots.mine.intro") }}</p>
    <List v-if="bots.length" segmented in-pane :label="t('bots.mine.title')">
      <ListItem
        v-for="bot in bots"
        :key="bot.id"
        :headline="bot.name"
        :supporting="[...botBadges(bot.certified).map((b) => badgeLabel(t, b)), t('bots.mine.places', { count: String(bot.places) })].join(' · ')"
        interactive
        :data-bot="bot.id"
        @click="emit('open', bot.id)"
      >
        <template #leading>
          <Avatar :name="bot.name" :src="bot.avatarSrc" :accent="bot.accent" size="row" />
        </template>
      </ListItem>
    </List>
    <p v-else class="settings-block__hint">{{ t("bots.mine.empty") }}</p>
  </div>
</template>
