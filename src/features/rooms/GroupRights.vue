<script setup lang="ts">
/**
 * The group's policy: who joins and how, the chat lock, group calls (for
 * everyone or for admins only), slow mode, the member limit, the bans and
 * the admin log. Each save is one commit every member checks.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { shownAccount } from "@/qxp2/store/shown";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import type { ConversationId, GroupPolicyChange, GroupPolicyView, JoinRule, MemberRef } from "@/qxp2/protocol";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import Switch from "@/ui/m3/Switch.vue";
import { chevronRight } from "@/ui/icons/symbols";
import { numberFormat } from "@/utils/intl";
import AdminLog from "./AdminLog.vue";
import PieceList from "./PieceList.vue";

const props = defineProps<{ group: ConversationId }>();
const { t, locale } = useI18n();

const view = computed(() => groups.groupOf(props.group));
const detail = computed(() => groups.state.detail[props.group]);

const join = ref<JoinRule>("inviteOnly");
const locked = ref(false);
const calls = ref(true);
const adminsOnly = ref(false);
const slow = ref(0);
const cap = ref("");
const busy = ref(false);
const error = ref("");

/** What is on screen follows the group until something here is changed and not saved. */
let from: GroupPolicyView | null = null;
function follow(policy: GroupPolicyView): void {
  from = policy;
  join.value = policy.join;
  locked.value = policy.locked;
  calls.value = policy.callsEnabled;
  adminsOnly.value = policy.callsAdminsOnly;
  slow.value = policy.slowModeSeconds;
  cap.value = String(policy.memberCap);
}
watch(
  () => detail.value?.policy,
  (policy) => {
    if (policy && !(from && Object.keys(changes(from)).length)) follow(policy);
  },
  { immediate: true }
);
/** The row whose choice is unfolded. */
const open = ref<"slow" | "cap" | "bans" | "log" | null>(null);
const unfold = (row: NonNullable<typeof open.value>): void => void (open.value = open.value === row ? null : row);

const JOINS: readonly JoinRule[] = ["inviteOnly", "approval", "open"];
const joinOptions = computed(() => JOINS.map((value) => ({ value, label: t(`groups.settings.join.${value}`) })));
const SLOW = [0, 10, 30, 60, 300, 900] as const;
const slowOptions = computed(() => SLOW.map((value) => ({ value, label: value === 0 ? t("groups.settings.slowOff") : value < 60 ? t("groups.settings.seconds", { count: String(value) }) : t("groups.settings.minutes", { count: String(value / 60) }) })));

/** People, not devices: 2 (or the members already in) to 1 000. */
const MEMBER_CAP_MAX = 1000;
const capValue = computed(() => (/^\d{1,4}$/.test(cap.value.trim()) ? Number(cap.value.trim()) : Number.NaN));
const capMin = computed(() => Math.max(2, view.value?.members ?? 2));
const capError = computed(() => (Number.isInteger(capValue.value) && capValue.value >= capMin.value && capValue.value <= MEMBER_CAP_MAX ? "" : t("groups.settings.capRange", { min: String(capMin.value), max: String(MEMBER_CAP_MAX) })));

async function act(action: () => Promise<void>): Promise<boolean> {
  busy.value = true;
  error.value = "";
  try {
    await action();
    return true;
  } catch (err) {
    error.value = errorText(t, errorCode(err));
    return false;
  } finally {
    busy.value = false;
  }
}

function changes(policy: GroupPolicyView): GroupPolicyChange {
  const change: GroupPolicyChange = {};
  if (join.value !== policy.join) change.join = join.value;
  if (locked.value !== policy.locked) change.locked = locked.value;
  if (calls.value !== policy.callsEnabled) change.callsEnabled = calls.value;
  if (adminsOnly.value !== policy.callsAdminsOnly) change.callsAdminsOnly = adminsOnly.value;
  if (slow.value !== policy.slowModeSeconds) change.slowModeSeconds = slow.value;
  if (capValue.value !== policy.memberCap) change.memberCap = capValue.value;
  return change;
}

const done = ref(false);
async function save(): Promise<void> {
  const policy = detail.value?.policy;
  if (!policy || capError.value) return;
  const change = changes(policy);
  const account = shownAccount();
  done.value = false;
  if (Object.keys(change).length && !(await act(() => groups.change(props.group, { kind: "policy", change }, account)))) return;
  // From here a late reading of the group no longer takes back what is changed next.
  if (detail.value) follow(detail.value.policy);
  done.value = true;
}

function nameOf(member: MemberRef): string {
  return groups.nameOf(props.group, member) ?? t("groups.someone");
}
</script>

<template>
  <form v-if="detail" class="group-pane" data-group-settings @submit.prevent="save">
    <h3 class="group-pane__label">{{ t("groups.settings.joinLabel") }}</h3>
    <PieceList across :options="joinOptions" :label="t('groups.settings.joinLabel')" :chosen="join" :busy="busy" data-group-join @choose="(value) => (join = value)" />
    <div class="group-switches">
      <Switch v-model="locked" name="groupLocked">{{ t("groups.settings.locked") }}<small>{{ t("groups.settings.lockedHint") }}</small></Switch>
      <button type="button" class="huge-row m3-interactive" :aria-expanded="open === 'slow'" data-group-slow @click="unfold('slow')">
        <span class="huge-row__label">{{ t("groups.settings.slowMode") }}</span><span class="huge-row__value">{{ slowOptions.find((o) => o.value === slow)?.label }}</span><MaterialSymbol class="m3-icon" :icon="chevronRight" />
      </button>
      <PieceList v-if="open === 'slow'" :options="slowOptions" :label="t('groups.settings.slowMode')" :chosen="slow" @choose="(value) => (slow = value)" />
      <Switch v-model="calls" name="groupCalls" data-group-calls>{{ t("groups.settings.calls") }}</Switch>
      <Switch v-model="adminsOnly" name="groupCallsAdminsOnly" :disabled="!calls" data-group-calls-admins>{{ t("groups.settings.callsAdminsOnly") }}</Switch>
      <button type="button" class="huge-row m3-interactive" :aria-expanded="open === 'cap'" data-group-cap @click="unfold('cap')">
        <span class="huge-row__label">{{ t("groups.settings.cap") }}</span><span class="huge-row__value">{{ Number.isNaN(capValue) ? "" : numberFormat(locale).format(capValue) }}</span><MaterialSymbol class="m3-icon" :icon="chevronRight" />
      </button>
      <template v-if="open === 'cap' || capError">
        <input v-model="cap" class="group-field" name="group-cap" :aria-label="t('groups.settings.cap')" :aria-invalid="capError ? true : undefined" :aria-describedby="capError ? 'group-cap-error' : undefined" autocomplete="off" inputmode="numeric" />
        <p v-if="capError" id="group-cap-error" class="huge__error" data-sheet="red" role="alert">{{ capError }}</p>
      </template>
      <button type="button" class="huge-row m3-interactive" :aria-expanded="open === 'bans'" :disabled="!detail.bans.length" data-group-bans @click="unfold('bans')">
        <span class="huge-row__label">{{ t("groups.settings.bans") }}</span><span class="huge-row__value">{{ numberFormat(locale).format(detail.bans.length) }}</span><MaterialSymbol class="m3-icon" :icon="chevronRight" />
      </button>
      <ul v-if="open === 'bans' && detail.bans.length" class="huge__people" :aria-label="t('groups.settings.bans')">
        <li v-for="member in detail.bans" :key="member" data-group-ban>
          <bdi>{{ nameOf(member) }}</bdi>
          <button type="button" class="huge-button is-short m3-interactive" :disabled="busy" @click="act(() => groups.change(group, { kind: 'unban', member }))">{{ t("groups.settings.unban") }}</button>
        </li>
      </ul>
      <button type="button" class="huge-row m3-interactive" :aria-expanded="open === 'log'" data-open-admin-log @click="unfold('log')">
        <span class="huge-row__label">{{ t("groups.log.title") }}</span><MaterialSymbol class="m3-icon" :icon="chevronRight" />
      </button>
      <AdminLog v-if="open === 'log'" :group="group" />
    </div>
    <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    <button type="submit" class="huge-button is-main m3-interactive" :disabled="busy || Boolean(capError)" data-group-settings-save>{{ t("groups.save") }}</button>
    <span class="m3-visually-hidden" role="status">{{ done ? t("groups.page.saved") : "" }}</span>
  </form>
</template>
