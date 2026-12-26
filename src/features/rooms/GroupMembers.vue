<script setup lang="ts">
/**
 * Who is in the group, by role then name. Picking a member opens what our
 * role may do to them; the search keeps the members whose name holds the text.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { groups } from "@/qxp2/store/groups";
import type { ConversationId, GroupMemberView, MemberRef } from "@/qxp2/protocol";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { search as searchSymbol } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import MemberMarks from "./MemberMarks.vue";
import VerifiedSummary from "./VerifiedSummary.vue";
import MemberListCheck from "./MemberListCheck.vue";

const props = defineProps<{ group: ConversationId; members: readonly GroupMemberView[]; active: MemberRef | null }>();
const emit = defineEmits<{ open: [member: MemberRef] }>();
const { t } = useI18n();
const detail = computed(() => groups.state.detail[props.group]);
const search = ref("");
const shown = computed(() => {
  const q = search.value.trim().toLocaleLowerCase();
  return q ? props.members.filter((m) => (m.displayName ?? "").toLocaleLowerCase().includes(q)) : props.members;
});
function label(m: GroupMemberView): string {
  const name = m.displayName || t("groups.someone");
  return m.me ? t("groups.members.you", { name }) : name;
}
</script>

<template>
  <div class="group-people">
    <label class="group-search">
      <MaterialSymbol class="m3-icon" :icon="searchSymbol" />
      <input v-model="search" type="search" name="member-search" :placeholder="t('groups.members.search')" :aria-label="t('groups.members.search')" autocomplete="off" data-group-member-search />
    </label>
    <p v-if="!shown.length" class="group-pane__text" role="status" data-group-member-none>{{ t("groups.members.noMatch") }}</p>
    <ul v-else class="group-people__list" :aria-label="t('groups.members.title')" data-group-members>
      <li v-for="m in shown" :key="m.member" class="group-people__row" :class="{ 'is-open': m.member === active }">
        <button type="button" class="group-people__one m3-interactive m3-ring-in" :aria-current="m.member === active || undefined" data-member @click="emit('open', m.member)">
          <span class="m3-state motion-state" aria-hidden="true"></span>
          <Avatar class="group-people__face" :name="m.displayName || '?'" :accent="accentFor(m.member)" />
          <span class="group-people__name"><bdi>{{ label(m) }}</bdi><MemberMarks :group="group" :member="m" /></span>
          <span class="group-people__role" :class="{ 'is-role': m.role }">{{ t(`groups.role.${m.role ?? "member"}`) }}</span>
        </button>
      </li>
    </ul>
    <VerifiedSummary :members="members" />
    <MemberListCheck v-if="detail?.fingerprint" :fingerprint="detail.fingerprint" />
  </div>
</template>
