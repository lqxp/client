<script setup lang="ts">
/** What an open conversation says of a changed key, as in ChatLayout (screenshot harness only). */
import { useI18n } from "@/composables/useI18n";
import NoticeCard from "@/shell/NoticeCard.vue";
import Button from "@/ui/m3/Button.vue";
import ChatsMock from "./ChatsMock.vue";
import type { ChatsFixture } from "./screenFixtures";

defineProps<{ chats: ChatsFixture; name: string; failed?: boolean }>();
const { t } = useI18n();
</script>

<template>
  <ChatsMock :fixture="chats" detail-open>
    <template #above>
      <div class="conversation-notices">
        <NoticeCard class="page-word" data-key-banner tone="alarm" role="alert" :title="t(failed ? 'conversation.keyGate.failed' : 'conversation.keyGate.title', { name })">
          <p>{{ t("conversation.keyGate.recheck", { name }) }}</p>
          <template #actions><Button variant="tonal">{{ t("conversation.keyGate.verify") }}</Button></template>
        </NoticeCard>
      </div>
    </template>
  </ChatsMock>
</template>
