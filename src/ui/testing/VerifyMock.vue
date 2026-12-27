<script setup lang="ts">
/** The verification sheet over the conversation, with fixture data (screenshot harness only). */
import ChatsMock from "./ChatsMock.vue";
import PageDialog from "@/ui/PageDialog.vue";
import "@/shell/SafetyNumberDialog.vue";
import { chatTint } from "@/ui/chatTint";
import { accentFor } from "@/features/chat/types";
import type { ConversationId } from "@/qxp2/protocol";
import VerifyPane from "@/features/verify/VerifyPane.vue";
import KeyChangedAgain from "@/features/verify/KeyChangedAgain.vue";
import { useI18n } from "@/composables/useI18n";
import type { ChatsFixture, VerifyFixture } from "./screenFixtures";

defineProps<{ chats: ChatsFixture; fixture: VerifyFixture; changedAgain?: boolean }>();
const { t } = useI18n();
</script>

<template>
  <ChatsMock :fixture="chats" detail-open />
  <PageDialog :label="t(changedAgain ? 'shell.safety.changedAgainTitle' : 'shell.safety.title', { name: fixture.name })">
    <header class="verify-head">
      <h1>{{ t(changedAgain ? "shell.safety.changedAgainTitle" : "shell.safety.title", { name: fixture.name }) }}</h1>
    </header>
    <div class="verify-page">
      <KeyChangedAgain v-if="changedAgain" :name="fixture.name" />
      <VerifyPane v-else v-bind="fixture" :tint="chatTint('', accentFor(fixture.name as ConversationId))" :colour="chatTint('', accentFor(fixture.name as ConversationId))['--chat-dark']" :result="null" :scanning="false" error="" />
    </div>
  </PageDialog>
</template>
