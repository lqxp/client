<script setup lang="ts">
/**
 * The list over the composer while a mention is typed. The composer keeps
 * the focus (combobox pattern): it passes its keys to `onKey` and points
 * `aria-activedescendant` at `activeId`. "@everyone" is offered only to
 * roles that may use it; every receiver drops anyone else's. It borrows
 * the notice card's surface and the menu's items.
 */
import { computed, ref, useId, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import type { GroupMemberView } from "@/qxp2/protocol";
import Avatar from "@/ui/Avatar.vue";
import { MAX_MENTIONS, mentionCandidates, offersEveryone, type MentionPick } from "./mentions";

const props = defineProps<{ members: readonly GroupMemberView[]; query: string; everyoneAllowed: boolean; mentioned: number }>();
const emit = defineEmits<{ pick: [pick: MentionPick]; dismiss: [] }>();
const { t } = useI18n();
const listId = useId();
const active = ref(0);

const full = computed(() => props.mentioned >= MAX_MENTIONS);
const options = computed<MentionPick[]>(() => {
  const members: MentionPick[] = full.value ? [] : mentionCandidates(props.members, props.query).map((member) => ({ kind: "member", member }));
  return offersEveryone(props.everyoneAllowed, props.query, t("groups.mention.everyoneWord")) ? [{ kind: "everyone" }, ...members] : members;
});
const activeId = computed(() => (options.value.length ? `${listId}-${active.value}` : undefined));
watch(options, () => (active.value = 0));

function onKey(event: KeyboardEvent): boolean {
  const count = options.value.length;
  if (event.key === "Escape") {
    emit("dismiss");
  } else if (!count) {
    return false;
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    active.value = (active.value + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
  } else if (event.key === "Enter" || event.key === "Tab") {
    const choice = options.value[active.value];
    if (choice) emit("pick", choice);
  } else {
    return false;
  }
  event.preventDefault();
  return true;
}

defineExpose({ onKey, activeId, listId });
</script>

<template>
  <ul v-if="options.length" :id="listId" class="conversation-notices notice-card notice-card--info" role="listbox" :aria-label="t('groups.mention.label')">
    <li
      v-for="(option, i) in options"
      :id="`${listId}-${i}`"
      :key="option.kind === 'member' ? option.member.member : 'everyone'"
      role="option"
      :aria-selected="i === active"
      :class="['m3-menu-item', { 'is-selected': i === active }]"
      data-mention-option
      @mousedown.prevent="emit('pick', option)"
    >
      <template v-if="option.kind === 'member'">
        <Avatar :name="option.member.displayName ?? ''" size="sm" />
        <span class="m3-menu-item__label">{{ option.member.displayName }}</span>
      </template>
      <span v-else class="m3-menu-item__label">@{{ t("groups.mention.everyoneWord") }} · {{ t("groups.mention.everyoneHint") }}</span>
    </li>
  </ul>
  <p v-else class="conversation-notices settings-block__hint" role="status">{{ full ? t("groups.mention.full", { count: String(MAX_MENTIONS) }) : t("groups.mention.none") }}</p>
</template>
