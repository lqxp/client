<script setup lang="ts">
/**
 * Settings → My bots → Create a bot, in a tall sheet: the profile people
 * will see (banner, picture, name, description) and the commands it
 * answers. The Bot badge is not a choice: every bot carries it.
 */
import { computed, reactive } from "vue";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import BadgeIcon from "@/ui/BadgeIcon.vue";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import TextField from "@/ui/m3/TextField.vue";
import { add, close, image, photoCamera } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import { COMMAND_RE, type BotDraft } from "./types";

const MAX_COMMANDS = 25;
const props = withDefaults(defineProps<{ open: boolean; initial: BotDraft; busy?: boolean }>(), { busy: false });
const emit = defineEmits<{ create: [draft: BotDraft]; cancel: []; pickAvatar: []; pickBanner: [] }>();
const { t } = useI18n();

const draft = reactive<BotDraft>({ ...props.initial, commands: props.initial.commands.map((c) => ({ ...c })) });
const badCommand = (name: string): boolean => name !== "" && !COMMAND_RE.test(name);
const ready = computed(() => draft.name.trim() !== "" && draft.commands.every((c) => COMMAND_RE.test(c.name) && c.description.trim() !== ""));
const accent = computed(() => accentFor(draft.name || "bot"));

function submit(): void {
  if (ready.value && !props.busy) emit("create", draft);
}
</script>

<template>
  <Sheet :open="props.open" :title="t('bots.form.title')" detent="full" @close="emit('cancel')">
    <form class="bot-form" data-bot-form @submit.prevent="submit">
      <p class="settings-block__hint">{{ t("bots.form.intro") }}</p>

      <div :class="['bot-form__look', `avatar--${accent}`]">
        <div class="bot-form__banner">
          <img v-if="draft.bannerSrc" :src="draft.bannerSrc" alt="" />
          <Button class="bot-form__banner-pick" variant="tonal" size="xs" :icon="image" :disabled="props.busy" @click="emit('pickBanner')">{{ t("bots.form.banner") }}</Button>
        </div>
        <div class="bot-form__face">
          <span class="bot-form__avatar"><Avatar :name="draft.name || '?'" :src="draft.avatarSrc" :accent="accent" size="xl" /></span>
          <Button variant="tonal" size="xs" :icon="photoCamera" :disabled="props.busy" @click="emit('pickAvatar')">{{ t("bots.form.avatar") }}</Button>
        </div>
      </div>

      <TextField v-model="draft.name" :label="t('bots.form.name')" :maxlength="32" :disabled="props.busy" required>
        <template #trailing><BadgeIcon badge="bot" /></template>
      </TextField>
      <p class="settings-block__hint bot-form__badge-note"><BadgeIcon badge="bot" small />{{ t("bots.form.badgeNote") }}</p>
      <TextField v-model="draft.description" :label="t('bots.form.description')" :maxlength="300" :rows="3" :disabled="props.busy" />

      <section class="settings-block" aria-labelledby="bot-commands">
        <h3 id="bot-commands" class="settings-block__label">{{ t("bots.form.commands") }}</h3>
        <p class="settings-block__hint">{{ t("bots.form.commandsHint") }}</p>
        <ol class="bot-form__commands">
          <li v-for="(command, i) in draft.commands" :key="i" class="bot-form__command">
            <span class="bot-form__slash" aria-hidden="true">/</span>
            <div class="bot-form__command-name">
              <TextField
                v-model="command.name"
                :label="t('bots.form.command')"
                :maxlength="32"
                :counter="false"
                :error="badCommand(command.name) ? t('bots.form.commandRule') : ''"
                :disabled="props.busy"
                spellcheck="false"
              />
            </div>
            <div class="bot-form__command-text">
              <TextField v-model="command.description" :label="t('bots.form.commandText')" :maxlength="100" :counter="false" :disabled="props.busy" />
            </div>
            <IconButton class="bot-form__remove" :icon="close" :label="t('bots.form.removeCommand', { command: command.name || String(i + 1) })" :disabled="props.busy" @click="draft.commands.splice(i, 1)" />
          </li>
        </ol>
        <Button class="settings-block__start" variant="outlined" :icon="add" :disabled="props.busy || draft.commands.length >= MAX_COMMANDS" @click="draft.commands.push({ name: '', description: '' })">{{ t("bots.form.addCommand") }}</Button>
      </section>

    </form>
    <template #actions>
      <Button variant="text" :disabled="props.busy" @click="emit('cancel')">{{ t("oauth.cancel") }}</Button>
      <Button size="m" :disabled="props.busy || !ready" @click="submit">{{ t("bots.form.create") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .bot-form__look {
    overflow: hidden;
    border-radius: var(--r-extra-large);
    background-color: var(--card-in);
  }

  .bot-form__banner {
    position: relative;
    display: flex;
    align-items: flex-start;
    justify-content: flex-end;
    block-size: var(--s-64);
    padding: var(--s-12);
    padding-block-end: var(--s-48);
    background-color: var(--_bg);
  }

  .bot-form__banner > img {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .bot-form__face {
    display: flex;
    align-items: flex-end;
    gap: var(--s-16);
    margin-block-start: calc(-1 * var(--s-48));
    padding: 0 var(--s-24) var(--s-20);
  }

  .bot-form__avatar {
    display: inline-flex;
    border: var(--s-4) solid var(--card-in);
    border-radius: var(--r-full);
  }

  /* A transparent picture has no disc behind it, so no ring around one. */
  .bot-form__avatar:has(.avatar--image) {
    border-color: transparent;
  }

  .bot-form__badge-note {
    display: flex;
    align-items: center;
    gap: var(--s-8);
    margin-block-start: calc(-1 * var(--s-16));
  }

  .bot-form__commands {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .bot-form__command {
    display: grid;
    grid-template-columns: auto minmax(0, 2fr) minmax(0, 3fr) auto;
    align-items: start;
    gap: var(--s-8);
  }

  .bot-form__command-name,
  .bot-form__command-text {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }

  .bot-form__slash {
    padding-block-start: var(--s-16);
    color: var(--c-on-surface-variant);
    font: var(--t-title-large);
  }

  .bot-form {
    display: flex;
    flex-direction: column;
    gap: var(--s-24);
  }

  @media (width < 600px) {
    .bot-form__command {
      grid-template-columns: auto minmax(0, 1fr) auto;
    }

    .bot-form__command-text {
      grid-row: 2;
      grid-column: 2 / 4;
    }

    .bot-form__remove {
      grid-row: 1;
      grid-column: 3;
    }
  }
}
</style>
