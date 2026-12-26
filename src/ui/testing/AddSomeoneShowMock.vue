<script setup lang="ts">
/** "Add someone" on its "Show my code" step: the real dialog, its link made without a server. */
import { onMounted } from "vue";
import InviteDialog from "@/shell/InviteDialog.vue";
import { conversations } from "@/qxp2/store/conversations";
import { inviteLink } from "@/qxp2/decode";

conversations.createInvite = () => Promise.resolve(inviteLink("https://chat.example/#/join?invite=Vb7Qm2xT9pLr4Zc8Hn5Ws3"));
onMounted(() => {
  // The sheet draws a tick after its parent: click as soon as the button is there.
  const timer = setInterval(() => {
    const button = document.querySelector<HTMLElement>("[data-add-show] button");
    if (!button) return;
    clearInterval(timer);
    button.click();
  }, 50);
});
</script>

<template>
  <InviteDialog :open="true" initial-link="" />
</template>
