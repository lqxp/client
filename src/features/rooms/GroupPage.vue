<script setup lang="ts">
/**
 * The page of a group: its subjects as lines, the open one running
 * into its page. A wide window has both side by side, the page centred on
 * its line; a phone shows the lines, then the subject alone. Nothing here is
 * a dialog but the questions. Escape and the cross give the conversation
 * back as it was: it stays behind, out of reach (AppFrame).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { groups } from "@/qxp2/store/groups";
import type { ConversationId, GroupRole, MemberRef } from "@/qxp2/protocol";
import { accentFor } from "@/features/chat/types";
import SharedMediaPane from "@/features/media/SharedMediaPane.vue";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import LoadingIndicator from "@/ui/m3/LoadingIndicator.vue";
import { arrowBack, close, link, logout, notifications, notificationsOff, photoLibrary, shieldLock, timer } from "@/ui/icons/symbols";
import { chatTint } from "@/ui/chatTint";
import { numberFormat } from "@/utils/intl";
import GroupAbout from "./GroupAbout.vue";
import GroupMembers from "./GroupMembers.vue";
import GroupMember from "./GroupMember.vue";
import GroupRequests from "./GroupRequests.vue";
import GroupInvite from "./GroupInvite.vue";
import GroupRights from "./GroupRights.vue";
import GroupTimer from "./GroupTimer.vue";
import GroupMute from "./GroupMute.vue";
import GroupQuestion from "./GroupQuestion.vue";
import { questionParts, subjectAfter, subjectsFor, type GroupSubject } from "./groupPage";
import { useGroupMute } from "./useGroupMute";
import "@/features/settings/huge.css";
import "./groupPage.css";

const props = defineProps<{ group: ConversationId; /** What it opens at; `null`: the lines, or Group beside them. */ at: GroupSubject | null }>();
const emit = defineEmits<{ close: []; left: [] }>();
const { t, locale } = useI18n();

const view = computed(() => groups.groupOf(props.group));
const detail = computed(() => groups.state.detail[props.group]);
const name = computed(() => view.value?.name || t("qxp2.unnamed"));
const tint = computed(() => chatTint(groups.imageOf(props.group), accentFor(props.group)));
const waiting = computed(() => detail.value?.requests ?? []);
const lines = computed(() => (view.value ? subjectsFor(view.value, waiting.value.length) : []));
const mute = useGroupMute(props.group);
const count = (n: number): string => numberFormat(locale.value).format(n);
const label = (s: GroupSubject): string => (s === "members" ? t("groups.members.title") : t(`groups.page.${s}`));

const query = typeof matchMedia === "function" ? matchMedia("(width >= 900px)") : null;
const wide = ref(query?.matches ?? true);
const open = ref<GroupSubject | null>(props.at ?? (wide.value ? "group" : null));
const leaving = ref(false);
const root = useTemplateRef<HTMLElement>("root");

const RANK: Record<GroupRole, number> = { owner: 0, admin: 1, moderator: 2 };
const members = computed(() => [...(detail.value?.members ?? [])].sort((a, b) => (a.role ? RANK[a.role] : 3) - (b.role ? RANK[b.role] : 3) || (a.displayName ?? "").localeCompare(b.displayName ?? "")).map((m) => ({ ...m, leaves: [...m.leaves] })));
const picked = ref<MemberRef | null>(null);
/** Beside the list somebody is always open. */
const member = computed(() => members.value.find((m) => m.member === picked.value) ?? (wide.value ? (members.value.find((m) => !m.me) ?? members.value[0]) : undefined) ?? null);

const focusLine = (): void => (root.value?.querySelector<HTMLElement>(".group-line__press[aria-current=page]") ?? root.value?.querySelector<HTMLElement>(".group-line__press, .group-page__page"))?.focus({ preventScroll: true });
async function choose(s: GroupSubject): Promise<void> {
  if (s === "leave") {
    leaving.value = true;
    return;
  }
  picked.value = null;
  open.value = s;
  await nextTick();
  if (!wide.value) root.value?.querySelector<HTMLElement>(".group-page__page")?.focus();
}
/** One step out: the member, the subject, then the page. */
async function back(): Promise<void> {
  if (wide.value || open.value === null) return emit("close");
  const from = open.value;
  if (picked.value) picked.value = null;
  else if (props.at === from) return emit("close");
  else open.value = null;
  await nextTick();
  const line = open.value === null ? root.value?.querySelector<HTMLElement>(`[data-subject=${from}]`) : root.value?.querySelector<HTMLElement>(".group-page__page");
  line?.focus();
}
watch(lines, async (now) => {
  const next = subjectAfter(open.value, now);
  if (next === open.value) return;
  open.value = wide.value ? next : null;
  await nextTick();
  focusLine();
});
const leave = questionParts(() => t("groups.leave.confirm"));
async function leaveNow(): Promise<void> {
  await groups.change(props.group, { kind: "leave" });
  emit("left");
}
defineExpose({ back });

/** The page is centred on its line and stays in the window; Group shares its line's top edge. */
function place(): void {
  const box = root.value;
  const page = box?.querySelector<HTMLElement>(".group-page__page");
  const line = box?.querySelector<HTMLElement>(".group-line.is-open");
  if (!box || !page) return;
  if (!wide.value || !line) return void page.style.removeProperty("--_y");
  const frame = box.getBoundingClientRect();
  const at = line.getBoundingClientRect();
  const from = at.top - frame.top;
  const high = page.offsetHeight;
  const top = open.value === "group" ? Math.max(8, from) : Math.max(8, Math.min(from + (at.height - high) / 2, frame.height - 8 - high));
  page.style.setProperty("--_y", `${Math.round(top)}px`);
  page.style.setProperty("--_least", `${Math.round(at.height) + (open.value === "group" ? 0 : 80)}px`);
  // Its corner is square where the line meets it.
  page.style.setProperty("--_tl", from < top + 24 ? "0px" : "24px");
  page.style.setProperty("--_bl", from + at.height > top + high - 24 ? "0px" : "24px");
}
let sizes: ResizeObserver | undefined;
function watchSizes(): void {
  sizes?.disconnect();
  for (const el of [root.value, root.value?.querySelector(".group-page__page")]) if (el) sizes?.observe(el);
  place();
}
const turned = (): void => {
  wide.value = query?.matches ?? true;
  if (wide.value) open.value ??= "group";
};
watch([open, wide], watchSizes, { flush: "post" });
onMounted(() => {
  sizes = new ResizeObserver(place);
  query?.addEventListener("change", turned);
  watchSizes();
  void mute.read();
  focusLine();
});
onBeforeUnmount(() => {
  sizes?.disconnect();
  query?.removeEventListener("change", turned);
});
</script>

<template>
  <div v-if="view" ref="root" class="group-page" :class="{ 'is-wide': wide }" :style="tint" :data-group-info="open ?? 'lines'">
    <nav v-if="wide || open === null" class="group-page__lines" :aria-label="t('groups.info.title')" @scroll.passive="place">
      <div
        v-for="(s, n) in lines"
        :key="s"
        class="group-line"
        :class="[`is-${s}`, { 'is-open': wide && s === open, 'is-waiting': s !== open && s !== 'group' && s !== 'requests' }]"
        :data-hold="n % 2 ? 'end' : 'start'"
        :data-sheet="s === 'requests' && s !== open ? 'green' : 'chat'"
      >
        <IconButton v-if="s === 'group' && !wide" class="group-page__back" :icon="arrowBack" :label="t('shell.back')" @click="back" />
        <button type="button" class="group-line__press m3-interactive m3-ring-in" :aria-current="wide && s === open ? 'page' : undefined" :data-subject="s" :data-open-invite="s === 'invite' ? '' : undefined" :data-open-group-settings="s === 'rights' ? '' : undefined" :data-open-group-about="s === 'group' && detail?.about.mayEdit ? '' : undefined" :data-shared-media-open="s === 'media' ? '' : undefined" :data-group-leave="s === 'leave' ? '' : undefined" @click="choose(s)">
          <span class="m3-state motion-state" aria-hidden="true"></span>
          <template v-if="s === 'group'">
            <Avatar class="group-line__picture" :name="name" :src="groups.imageOf(group)" :accent="accentFor(group)" square />
            <span class="group-line__words"><span class="group-line__name"><bdi>{{ name }}</bdi></span><span class="group-line__count">{{ t("groups.members.count", { count: String(view.members) }) }}</span></span>
          </template>
          <template v-else>
            <span class="group-line__name">{{ label(s) }}</span>
            <span class="group-line__state">
              <template v-if="s === 'members'">
                <span class="group-line__faces" aria-hidden="true"><Avatar v-for="m in members.slice(0, 4)" :key="m.member" class="group-line__face" :name="m.displayName || '?'" :accent="accentFor(m.member)" /></span>
                <span v-if="view.members > 4">+{{ count(view.members - 4) }}</span>
              </template>
              <template v-else-if="s === 'requests'">
                <span class="group-line__faces" aria-hidden="true"><Avatar v-for="r in waiting.slice(0, 3)" :key="r.request" class="group-line__face" :name="r.displayName" :accent="accentFor(r.request)" /></span>
                <span class="group-line__waiting"><span aria-hidden="true">{{ count(waiting.length) }}</span><span class="m3-visually-hidden">{{ t("groups.page.waiting", { count: count(waiting.length) }) }}</span></span>
              </template>
              <template v-else-if="s === 'invite'"><MaterialSymbol class="m3-icon" :icon="link" /><span v-if="detail?.links.length">{{ count(detail.links.length) }}</span></template>
              <template v-else-if="s === 'rights'"><MaterialSymbol class="m3-icon" :icon="shieldLock" /><span v-if="detail" class="group-line__value">{{ t(`groups.settings.join.${detail.policy.join}`) }}</span></template>
              <template v-else-if="s === 'messages'"><MaterialSymbol class="m3-icon" :icon="timer" /><span class="group-line__value">{{ t(`shell.privacy.timer.${detail?.policy.timer ?? view.timer}`) }}</span></template>
              <template v-else-if="s === 'notifications'"><MaterialSymbol class="m3-icon" :icon="mute.until.value ? notificationsOff : notifications" /><span v-if="mute.until.value" class="m3-visually-hidden">{{ t("shell.conversationSettings.muteLabel") }}</span></template>
              <MaterialSymbol v-else class="m3-icon" :icon="s === 'media' ? photoLibrary : logout" />
            </span>
          </template>
        </button>
      </div>
    </nav>

    <section v-if="open" :key="open" class="group-page__page" :class="`is-${open}`" data-sheet="chat" tabindex="-1" aria-labelledby="group-page-title" :data-group-subject="open">
      <header class="group-page__head" :class="{ 'm3-visually-hidden': wide }">
        <IconButton v-if="!wide" class="group-page__back" :icon="arrowBack" :label="t('shell.back')" @click="back" />
        <h2 id="group-page-title" :class="{ 'm3-visually-hidden': !wide && picked }">{{ label(open) }}</h2>
      </header>
      <LoadingIndicator v-if="!detail && open !== 'notifications' && open !== 'media'" class="group-page__wait" :label="t('shell.attachment.loading')" />
      <GroupAbout v-else-if="open === 'group'" :group="group" />
      <template v-else-if="open === 'members'">
        <GroupMembers v-show="wide || !picked" :group="group" :members="members" :active="member?.member ?? null" @open="picked = $event" />
        <GroupMember v-if="member && (wide || picked)" :key="member.member" :group="group" :member="member" :tint="tint" @gone="picked = null" />
      </template>
      <GroupRequests v-else-if="open === 'requests'" :group="group" />
      <GroupInvite v-else-if="open === 'invite'" :group="group" :colour="tint['--chat-dark']" />
      <GroupRights v-else-if="open === 'rights'" :group="group" />
      <GroupTimer v-else-if="open === 'messages'" :group="group" />
      <GroupMute v-else-if="open === 'notifications'" :mute="mute" />
      <div v-else class="group-pane"><SharedMediaPane :conversation="group" @jump="emit('close')" /></div>
    </section>
    <IconButton v-if="wide" class="group-page__close" :icon="close" :label="t('m3.close')" data-group-page-close @click="emit('close')" />
    <GroupQuestion :open="leaving" :title="leave.title" :body="leave.body" :act="t('groups.leave.action')" :run="leaveNow" :tint="tint" yes="data-group-leave-yes" @close="leaving = false" />
  </div>
</template>
