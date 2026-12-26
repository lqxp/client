<script setup lang="ts">
/**
 * Kêr settings → Bots: each bot added to this Kêr, its rooms and what it
 * may do. Edit opens the add flow at "rooms"; Remove asks first, in a sheet.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import BadgeList from "@/ui/BadgeList.vue";
import { botBadges, type AddedBot } from "./types";

const props = withDefaults(defineProps<{ ker: string; bots: readonly AddedBot[]; confirming?: string | null; busy?: boolean }>(), { confirming: null, busy: false });
const emit = defineEmits<{ edit: [id: string]; remove: [id: string] }>();
const { t } = useI18n();
const asking = ref<string | null>(props.confirming);
const target = computed(() => props.bots.find((b) => b.bot.id === asking.value)?.bot ?? null);

function confirm(): void {
  if (asking.value) emit("remove", asking.value);
  asking.value = null;
}
</script>

<template>
  <div class="settings-pane__body" data-ker-bots>
    <div class="settings-pane__head">
      <h2 class="settings-pane__title">{{ t("bots.ker.title") }}</h2>
    </div>
    <p class="settings-block__hint">{{ t("bots.ker.intro", { ker: props.ker }) }}</p>
    <ul v-if="props.bots.length" class="ker-bots">
      <li v-for="added in props.bots" :key="added.bot.id" class="ker-bots__item" :data-bot="added.bot.id">
        <Avatar :name="added.bot.name" :src="added.bot.avatarSrc" :accent="added.bot.accent" size="md" />
        <div class="ker-bots__text">
          <strong class="ker-bots__name">{{ added.bot.name }}</strong>
          <BadgeList :badges="botBadges(added.bot.certified)" :label="t('bots.kind')" />
          <span>{{ t("bots.ker.rooms", { rooms: added.rooms.map((r) => r.name).join(", ") }) }}</span>
          <span>{{ t("bots.ker.can", { list: added.permissions.map((p) => t(`bots.flow.perm.${p}`)).join(", ") }) }}</span>
        </div>
        <div class="ker-bots__actions">
          <Button variant="tonal" :disabled="props.busy" :aria-label="t('bots.ker.editNamed', { bot: added.bot.name })" @click="emit('edit', added.bot.id)">{{ t("bots.ker.edit") }}</Button>
          <Button variant="text" :disabled="props.busy" :aria-label="t('bots.ker.removeNamed', { bot: added.bot.name })" @click="asking = added.bot.id">{{ t("bots.ker.remove") }}</Button>
        </div>
      </li>
    </ul>
    <p v-else class="settings-block__hint">{{ t("bots.ker.empty") }}</p>

    <Sheet :open="target !== null" :title="t('bots.ker.removeTitle', { bot: target?.name ?? '', ker: props.ker })" role="alertdialog" @close="asking = null">
      <p class="ker-bots__confirm">{{ t("bots.ker.removeBody", { bot: target?.name ?? "", ker: props.ker }) }}</p>
      <template #actions>
        <Button variant="text" @click="asking = null">{{ t("oauth.cancel") }}</Button>
        <Button variant="danger" @click="confirm">{{ t("bots.ker.remove") }}</Button>
      </template>
    </Sheet>
  </div>
</template>

<style>
@layer components {
  .ker-bots {
    display: flex;
    flex-direction: column;
    gap: var(--list-segmented-gap);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ker-bots__item {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--s-12) var(--s-16);
    padding: var(--s-16);
    border-radius: var(--r-extra-small);
    background-color: var(--card-in);
  }

  .ker-bots__item:first-child {
    border-start-start-radius: var(--r-large-increased);
    border-start-end-radius: var(--r-large-increased);
  }

  .ker-bots__item:last-child {
    border-end-start-radius: var(--r-large-increased);
    border-end-end-radius: var(--r-large-increased);
  }

  .ker-bots__text {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    gap: var(--s-4);
    min-inline-size: var(--s-64);
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }

  .ker-bots__name {
    color: var(--c-on-surface);
    font: var(--t-title-medium);
  }

  .ker-bots__actions {
    display: flex;
    gap: var(--s-8);
  }

  @media (width < 600px) {
    .ker-bots__actions {
      flex-basis: 100%;
      justify-content: flex-end;
    }
  }

  .ker-bots__confirm {
    margin: 0;
    color: var(--c-on-surface-variant);
    font: var(--t-body-medium);
  }
}
</style>
