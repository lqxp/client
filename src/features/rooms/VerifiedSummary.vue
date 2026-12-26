<script setup lang="ts">
/** How many of the other members this device verified, with a nudge while some are not. */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import type { GroupMemberView } from "@/qxp2/protocol";

const props = defineProps<{ members: readonly GroupMemberView[] }>();
const { t } = useI18n();
const others = computed(() => props.members.filter((m) => !m.me));
const verified = computed(() => others.value.filter((m) => m.verified).length);
</script>

<template>
  <p v-if="others.length" class="group-pane__text is-quiet" data-verified-summary>
    {{ t("groupTrust.summary", { count: String(verified), total: String(others.length) }) }}
    <template v-if="verified < others.length">{{ t("groupTrust.nudge") }}</template>
  </p>
</template>
