<script setup lang="ts">
/**
 * What our role lets us do to one member: role (owner only), mute, remove,
 * remove and ban. Removing and banning ask once more and say what follows
 * for messages. The core refuses anything the policy forbids.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { dateFormat } from "@/utils/intl";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import { canModerate, powersOf, rolesFor } from "@/qxp2/store/groupRules";
import type { ConversationId, GroupChange, GroupMemberView, GroupRole } from "@/qxp2/protocol";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { block, chevronRight, notificationsOff, personRemove } from "@/ui/icons/symbols";
import { accentFor } from "@/features/chat/types";
import { questionParts } from "./groupPage";
import GroupQuestion from "./GroupQuestion.vue";
import PieceList from "./PieceList.vue";
import GroupBadgeChoice from "./GroupBadgeChoice.vue";
import MemberTrust from "./MemberTrust.vue";
import { v1Scope } from "@/config/v1Scope";

const props = defineProps<{ group: ConversationId; member: GroupMemberView; tint: Record<string, string> }>();
const emit = defineEmits<{ gone: [] }>();
const { t, locale } = useI18n();

const view = computed(() => groups.groupOf(props.group));
const name = computed(() => props.member.displayName || t("groups.someone"));
const powers = computed(() => (view.value ? powersOf(view.value) : null));
const moderable = computed(() => Boolean(view.value && canModerate(view.value, props.member)));
const confirming = ref(false);
const busy = ref(false);
const error = ref("");
const done = ref("");

const asked = ref<"remove" | "ban">("remove");
const question = computed(() => questionParts((who) => t(asked.value === "ban" ? "groups.member.banConfirm" : "groups.member.removeConfirm", { name: who }), name.value));
const muting = ref(false);

type RoleChoice = GroupRole | "member";
const roleOptions = computed((): { value: RoleChoice; label: string }[] => [
  { value: "member", label: t("groups.role.member") },
  ...(view.value ? [...rolesFor(view.value.kind)].reverse() : []).map((role): { value: RoleChoice; label: string } => ({ value: role, label: t(`groups.role.${role}`) }))
]);

const HOUR_MS = 3_600_000;
/** Mute lengths from now; `Number.MAX_SAFE_INTEGER` is the core's "until unmuted". */
const MUTES = [0, HOUR_MS, 8 * HOUR_MS, 24 * HOUR_MS, Number.MAX_SAFE_INTEGER] as const;
const MUTE_KEYS = ["groups.member.notMuted", "groups.member.mute1h", "groups.member.mute8h", "groups.member.mute1d", "groups.member.muteUntil"] as const;
const muteOptions = computed(() => MUTES.map((value, i) => ({ value, label: t(MUTE_KEYS[i] ?? MUTE_KEYS[0]) })));
const mutedUntil = computed(() => {
  const until = props.member.mutedUntilMs;
  if (until === undefined || until <= Date.now()) return "";
  if (until >= Number.MAX_SAFE_INTEGER) return t("groups.member.mutedOpen");
  return t("groups.member.mutedUntil", { time: dateFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }).format(new Date(until)) });
});

async function run(change: GroupChange, doneText: string): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    await groups.change(props.group, change);
    done.value = doneText;
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

function setRole(value: RoleChoice): void {
  const m = props.member;
  void run({ kind: "role", member: m.member, role: value === "member" ? null : value }, t("groups.member.roleSaved"));
}

function setMute(value: number): void {
  const m = props.member;
  const untilMs = value === 0 ? null : value === Number.MAX_SAFE_INTEGER ? value : Date.now() + value;
  void run({ kind: "mute", member: m.member, untilMs }, untilMs === null ? t("groups.member.unmuted", { name: name.value }) : t("groups.member.muted", { name: name.value }));
}

function ask(what: "remove" | "ban"): void {
  asked.value = what;
  confirming.value = true;
}
/** Asked again after a refusal, by the same button. */
async function confirm(): Promise<void> {
  await groups.change(props.group, { kind: asked.value, member: props.member.member });
  emit("gone");
}
</script>

<template>
  <div v-if="powers" class="group-pane group-member" data-member-sheet>
    <Avatar class="group-member__face" :name="name" :accent="accentFor(member.member)" />
    <h3 class="group-member__name"><bdi>{{ name }}</bdi></h3>
    <template v-if="powers.manageRoles && !member.me && member.role !== 'owner'">
      <h4 class="group-pane__label">{{ t("groups.member.role") }}</h4>
      <PieceList across :options="roleOptions" :label="t('groups.member.role')" :chosen="member.role ?? 'member'" :busy="busy" data-member-role @choose="setRole" />
    </template>
    <p v-else class="group-pane__text is-quiet">{{ t(`groups.role.${member.role ?? "member"}`) }}</p>
    <template v-if="moderable">
      <button type="button" class="huge-row m3-interactive" :aria-expanded="muting" data-member-mute @click="muting = !muting">
        <MaterialSymbol class="m3-icon" :icon="notificationsOff" /><span class="huge-row__label">{{ t("groups.member.mute") }}</span><span class="huge-row__value">{{ mutedUntil || t("groups.member.notMuted") }}</span><MaterialSymbol class="m3-icon" :icon="chevronRight" />
      </button>
      <PieceList v-if="muting" :options="muteOptions" :label="t('groups.member.mute')" :chosen="mutedUntil ? null : 0" :busy="busy" @choose="setMute" />
    </template>
    <MemberTrust v-if="!member.me" :group="group" :member="member" />
    <template v-else>
      <p v-if="v1Scope.accountBadges" class="group-pane__text" data-member-self>{{ t("groups.member.self") }}</p>
      <GroupBadgeChoice :group="group" />
    </template>
    <div v-if="moderable" class="pieces">
      <button type="button" class="pieces__one m3-interactive m3-ring-in" data-member-remove @click="ask('remove')"><MaterialSymbol class="m3-icon" :icon="personRemove" /><span>{{ t("groups.member.remove") }}</span></button>
      <button type="button" class="pieces__one m3-interactive m3-ring-in" data-member-ban @click="ask('ban')"><MaterialSymbol class="m3-icon" :icon="block" /><span>{{ t("groups.member.ban") }}</span></button>
    </div>
    <span class="m3-visually-hidden" role="status">{{ done }}</span>
    <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    <GroupQuestion :open="confirming" :title="question.title" :body="question.body" :act="t(asked === 'ban' ? 'groups.member.ban' : 'groups.member.remove')" :run="confirm" :tint="tint" yes="data-member-confirm-yes" @close="confirming = false">
      <Avatar class="group-member__face" :name="name" :accent="accentFor(member.member)" />
    </GroupQuestion>
  </div>
</template>
