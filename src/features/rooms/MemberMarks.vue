<script setup lang="ts">
/** The marks after a member's name: verified by this device, and the badges the member proved in this group. */
import { useI18n } from "@/composables/useI18n";
import { computed } from "vue";
import { groups } from "@/qxp2/store/groups";
import type { ConversationId, GroupMemberView } from "@/qxp2/protocol";
import BadgeMark from "@/ui/BadgeMark.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { verifiedUser } from "@/ui/icons/symbols";
import { v1Scope } from "@/config/v1Scope";

const props = defineProps<{ group: ConversationId; member: GroupMemberView }>();
const { t } = useI18n();
const badges = computed(() => (v1Scope.accountBadges ? groups.badgesOf(props.group, props.member.member) : []));
</script>

<template>
  <span v-if="props.member.verified || badges.length" class="member-marks" data-member-marks>
    <MaterialSymbol v-if="props.member.verified" class="m3-icon member-marks__verified" :icon="verifiedUser" filled role="img" :aria-label="t('groupTrust.verified')" data-member-verified />
    <BadgeMark v-for="badge in badges.slice(0, 2)" :key="badge" :badge="badge" small />
  </span>
</template>

<style>
@layer components {
  .member-marks {
    display: inline-flex;
    align-items: center;
    gap: var(--s-4);
  }

  .member-marks__verified {
    color: var(--c-success);
  }
}
</style>
