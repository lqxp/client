<script setup lang="ts">
/**
 * "Add someone": the page of coloured bands, the same as the empty
 * chats list, over whatever is open. Groups have their two doors above.
 */
import EmptyChats from "@/features/chatlist/EmptyChats.vue";
import PageDialog from "@/ui/PageDialog.vue";
import type { PileActions } from "@/features/chatlist/pile";
import { useI18n } from "@/composables/useI18n";

const props = defineProps<{ actions: PileActions; initialLink: string; online?: boolean }>();
const emit = defineEmits<{ close: []; joined: []; newGroup: []; joinGroup: [] }>();
const { t } = useI18n();
</script>

<template>
  <PageDialog :label="t('shell.add.title')" data-add-page @close="emit('close')">
    <EmptyChats
      back
      groups
      :title="t('shell.add.title')"
      :actions="props.actions"
      :online="props.online ?? true"
      :paste-link="props.initialLink"
      :start="props.initialLink ? 'scan' : 'qr'"
      @close="emit('close')"
      @joined="emit('joined')"
      @new-group="emit('newGroup')"
      @join-group="emit('joinGroup')"
    />
  </PageDialog>
</template>
