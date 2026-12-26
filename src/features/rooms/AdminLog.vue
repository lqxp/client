<script setup lang="ts">
/** The group's admin log, newest first: every member's device keeps the same one. */
import { computed } from "vue";
import { useI18n } from "@/composables/useI18n";
import { dateFormat } from "@/utils/intl";
import { groups } from "@/qxp2/store/groups";
import type { ConversationId, GroupRole, MemberRef } from "@/qxp2/protocol";
import { logLine } from "./adminLog";

const props = defineProps<{ group: ConversationId }>();
const { t, locale } = useI18n();

const nameOf = (member: MemberRef) => groups.nameOf(props.group, member) ?? t("groups.someone");
const roleText = (role: GroupRole | undefined) => t(`groups.role.${role ?? "member"}`);
const lines = computed(() =>
  [...(groups.state.detail[props.group]?.log ?? [])].reverse().map((entry, i) => {
    const line = logLine(entry.action, nameOf(entry.actor), nameOf, roleText);
    return { id: i, text: t(line.key, line.params), at: dateFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.atMs)) };
  })
);
</script>

<template>
  <p v-if="!lines.length" class="group-pane__text is-quiet">{{ t("groups.log.empty") }}</p>
  <ul v-else class="group-log" :aria-label="t('groups.log.title')" data-admin-log>
    <li v-for="line in lines" :key="line.id"><span>{{ line.text }}</span> <time>{{ line.at }}</time></li>
  </ul>
</template>
