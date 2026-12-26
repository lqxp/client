<script setup lang="ts">
/** Which of the account's badges this group sees: a proof for this group and our member only, sent to the members now. */
import { onMounted, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import type { ConversationId } from "@/qxp2/protocol";
import BadgeChoice from "@/ui/BadgeChoice.vue";

const props = defineProps<{ group: ConversationId }>();
const { t } = useI18n();
const shown = ref<string[] | null>(null);
const busy = ref(false);
const error = ref("");

onMounted(() => {
  groups.shownBadges(props.group).then(
    (b) => (shown.value = b),
    (err: unknown) => (error.value = errorText(t, errorCode(err)))
  );
});

async function toggle(badge: string, show: boolean): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    shown.value = await groups.setBadge(props.group, badge, show);
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <BadgeChoice v-if="shown" :id="group" :hint="t('groupTrust.badgeHint')" :shown="shown" :busy="busy" @toggle="toggle" />
  <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
</template>
