<script setup lang="ts">
/** What a group cannot show: a change from a later version of the app, or messages still to come. */
import { useI18n } from "@/composables/useI18n";
import NoticeCard from "@/shell/NoticeCard.vue";
import Button from "@/ui/m3/Button.vue";

const props = defineProps<{ needsUpdate?: boolean | undefined; behind?: boolean | undefined }>();
const { t } = useI18n();
const reload = (): void => window.location.reload();
</script>

<template>
  <NoticeCard v-if="props.needsUpdate" role="status" data-group-needs-update>
    <p>{{ t("groups.notice.needsUpdate") }}</p>
    <template #actions><Button variant="text" @click="reload">{{ t("shell.release.reload") }}</Button></template>
  </NoticeCard>
  <NoticeCard v-if="props.behind" role="status" data-group-behind>
    <p>{{ t("groups.notice.behind") }}</p>
  </NoticeCard>
</template>
