<script setup lang="ts">
/**
 * The server's bot directory (Contacts and discovery): find a bot, read
 * what it is, and Add it, which opens the add flow at the bot.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import BadgeList from "@/ui/BadgeList.vue";
import Button from "@/ui/m3/Button.vue";
import TextField from "@/ui/m3/TextField.vue";
import { add, search } from "@/ui/icons/symbols";
import { botBadges, type BotCard } from "./types";

const props = defineProps<{ bots: readonly BotCard[] }>();
const emit = defineEmits<{ add: [id: string] }>();
const { t } = useI18n();
const query = ref("");
const fold = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const shown = computed(() => {
  const words = fold(query.value).split(/\s+/).filter(Boolean);
  return props.bots.filter((b) => words.every((w) => fold(`${b.name} ${b.description}`).includes(w)));
});
</script>

<template>
  <div class="settings-pane__body" data-bot-directory>
    <div class="settings-pane__head">
      <h2 class="settings-pane__title">{{ t("bots.directory.title") }}</h2>
    </div>
    <p class="settings-block__hint">{{ t("bots.directory.intro") }}</p>
    <TextField v-model="query" type="search" :icon="search" :label="t('bots.flow.search')" :counter="false" />
    <ul v-if="shown.length" class="bot-dir">
      <li v-for="bot in shown" :key="bot.id" class="bot-dir__item" :data-bot="bot.id">
        <Avatar :name="bot.name" :src="bot.avatarSrc" :accent="bot.accent" size="md" />
        <div class="bot-dir__text">
          <strong class="bot-dir__name">{{ bot.name }}</strong>
          <BadgeList :badges="botBadges(bot.certified)" :label="t('bots.kind')" />
          <span class="bot-dir__about">{{ bot.description }}</span>
        </div>
        <Button variant="tonal" :icon="add" :aria-label="t('bots.directory.addNamed', { bot: bot.name })" @click="emit('add', bot.id)">{{ t("bots.directory.add") }}</Button>
      </li>
    </ul>
    <p v-else class="settings-block__hint">{{ t("bots.flow.noMatch", { query }) }}</p>
  </div>
</template>

<style>
@layer components {
  .bot-dir {
    display: flex;
    flex-direction: column;
    gap: var(--list-segmented-gap);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .bot-dir__item {
    display: flex;
    align-items: center;
    gap: var(--s-16);
    padding: var(--s-16);
    border-radius: var(--r-extra-small);
    background-color: var(--card-in);
  }

  .bot-dir__item:first-child {
    border-start-start-radius: var(--r-large-increased);
    border-start-end-radius: var(--r-large-increased);
  }

  .bot-dir__item:last-child {
    border-end-start-radius: var(--r-large-increased);
    border-end-end-radius: var(--r-large-increased);
  }

  .bot-dir__text {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    gap: var(--s-4);
    min-inline-size: 0;
    font: var(--t-body-medium);
  }

  .bot-dir__name {
    font: var(--t-title-medium);
  }

  .bot-dir__about {
    color: var(--c-on-surface-variant);
  }
}
</style>
