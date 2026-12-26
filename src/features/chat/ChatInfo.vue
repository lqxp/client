<script setup lang="ts">
/**
 * The open chat's info: who it is and how sure we are of their key (the
 * way into verification), the chat's own settings, then the actions that
 * end it. The third pane from 1200 px, a sheet below.
 */
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import BadgeMark from "@/ui/BadgeMark.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import { block, personRemove, photoLibrary, settings, verifiedUser, warning, notVerified } from "@/ui/icons/symbols";
import type { Accent, HeaderTrust } from "@/features/chat/types";

const props = withDefaults(
  defineProps<{ name: string; avatarSrc: string; accent: Accent; trust: HeaderTrust; badges?: readonly string[] }>(),
  { badges: () => [] }
);
const emit = defineEmits<{ profile: []; safety: []; settings: []; media: []; block: []; unblock: []; remove: [] }>();
const { t } = useI18n();
</script>

<template>
  <div class="chat-info">
    <button type="button" class="chat-info__who" :aria-label="t('members.openProfile', { username: props.name })" @click="emit('profile')">
      <Avatar :name="props.name" :src="props.avatarSrc" :accent="props.accent" size="xl" />
    </button>
    <h2 class="chat-info__name">
      {{ props.name }}<BadgeMark v-for="badge in props.badges.slice(0, 2)" :key="badge" :badge="badge" />
    </h2>
    <List :label="t('conversation.info')">
      <ListItem
        :headline="t('qxp2.safety.show')"
        :supporting="trust === 'verified' ? t('qxp2.verified') : trust === 'keyChanged' || trust === 'checkFailed' ? t(`conversation.${trust}`) : t('conversation.notVerified')"
        :icon="trust === 'verified' ? verifiedUser : trust === 'keyChanged' || trust === 'checkFailed' ? warning : notVerified"
        :tone="trust === 'keyChanged' || trust === 'checkFailed' ? 'warning' : trust === 'verified' ? 'success' : 'secondary'"
        interactive
        chevron
        data-safety-open
        @click="emit('safety')"
      />
      <ListItem :headline="t('sharedMedia.title')" :supporting="t('sharedMedia.hint')" :icon="photoLibrary" interactive chevron data-shared-media-open @click="emit('media')" />
      <ListItem :headline="t('shell.conversationSettings.open')" :supporting="t('conversation.settingsHint')" :icon="settings" interactive chevron data-conversation-settings-open @click="emit('settings')" />
    </List>
    <List :label="t('conversation.danger')">
      <ListItem v-if="trust === 'blocked'" :headline="t('shell.contact.unblock')" :icon="block" interactive @click="emit('unblock')" />
      <ListItem v-else :headline="t('shell.contact.block')" :icon="block" tone="error" interactive @click="emit('block')" />
      <ListItem :headline="t('shell.contact.remove')" :icon="personRemove" tone="error" interactive @click="emit('remove')" />
    </List>
  </div>
</template>

<style>
@layer components {
  .chat-info {
    display: flex;
    flex-direction: column;
    gap: var(--s-16);
    padding: var(--s-24) var(--s-16);
    color: var(--c-on-surface);
  }

  .chat-info__who {
    align-self: center;
    border-radius: var(--r-full);
  }

  .chat-info__name {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--s-4);
    margin: 0 0 var(--s-8);
    font: var(--t-title-large);
  }
}
</style>
