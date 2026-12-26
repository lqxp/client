<script setup lang="ts">
/**
 * The Channels destination's list: the configuration's public channel, then
 * the channels this account follows or owns, each with our part in it and its
 * health. Nothing followed and no default channel: an empty pane that says how
 * to get one (the button for it is the frame's).
 */
import { onMounted } from "vue";
import { useI18n } from "@/composables/useI18n";
import { channel } from "@/qxp2/store/channel";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import { campaign } from "@/ui/icons/symbols";
import EmptyPane from "./EmptyPane.vue";
import ChannelHealthChip from "./ChannelHealthChip.vue";

/** `shown`: the channel on screen (`null` the default one), `undefined` none. */
defineProps<{ shown: string | null | undefined }>();
const emit = defineEmits<{ open: [id: string | null] }>();
const { t } = useI18n();

onMounted(() => {
  void channel.refreshFollowed();
});
</script>

<template>
  <List v-if="channel.status.value || channel.state.followed.length" class="chat__channel" :label="t('shell.nav.channels')" data-channel-list>
    <ListItem
      v-if="channel.status.value"
      :headline="channel.status.value.name || t('shell.channel.defaultName')"
      :trailing-text="t('shell.channel.public')"
      :icon="campaign"
      tone="tertiary"
      :selected="shown === null"
      interactive
      data-channel-entry
      @click="emit('open', null)"
    />
    <ListItem
      v-for="c in channel.state.followed"
      :key="c.channel"
      :headline="c.name || t('shell.channel.unnamed')"
      :supporting="c.description ?? ''"
      :icon="campaign"
      tone="secondary"
      :selected="shown === c.channel"
      interactive
      :data-channel-row="c.channel"
      @click="emit('open', c.channel)"
    >
      <template #trailing>
        <span class="channels-list__chips">
          <span v-if="channel.state.roles[c.channel]" class="chat__chip" data-channel-role>{{ t(channel.state.roles[c.channel] === "owner" ? "shell.channel.owner" : "shell.channel.moderator") }}</span>
          <ChannelHealthChip :health="c.health" />
        </span>
      </template>
    </ListItem>
  </List>
  <EmptyPane v-else :icon="campaign" :title="t('shell.channel.listEmpty')" :body="t('shell.channel.listEmptyBody')" data-channel-list-empty />
</template>

<style>
@layer components {
  .channels-list__chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--s-4);
    padding-inline-end: var(--s-8);
  }
}
</style>
