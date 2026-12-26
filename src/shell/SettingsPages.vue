<script setup lang="ts">
/** The open page of the settings (S/settings): which one, and the subject open in it. */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import AdminPage from "@/features/settings/AdminPage.vue";
import BadgesPage from "@/features/settings/BadgesPage.vue";
import SettingsPane from "@/features/settings/SettingsPane.vue";
import type { PageId } from "@/features/settings/sections";
import type { BadgeCard } from "@/features/settings/types";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { dedupeBadgeArtwork, normalizeBadgeId } from "@/config/badges";
import { adminAction, loadAdmin, type AdminView } from "@/qxp2/admin";
import AboutPage from "./settings/AboutPage.vue";
import AppearancePage from "./settings/AppearancePage.vue";
import CallsPage from "./settings/CallsPage.vue";
import DevicesSettingsPage from "./settings/DevicesSettingsPage.vue";
import MePage from "./settings/MePage.vue";
import NotificationsPage from "./settings/NotificationsPage.vue";
import PrivacyPage from "./settings/PrivacyPage.vue";

const props = defineProps<{ page: PageId; subject?: string | undefined; logoutAsked: boolean }>();
const emit = defineEmits<{ back: []; invite: []; badges: []; closed: []; askLogout: []; cancelLogout: [] }>();
const { t } = useI18n();
const state = session.state;

const PAGES = { appearance: AppearancePage, calls: CallsPage, privacy: PrivacyPage, notifications: NotificationsPage, devices: DevicesSettingsPage, about: AboutPage } as const;
/** The subject a page opens on. */
const FIRST = { appearance: "theme", calls: "voice", privacy: "level", notifications: "show", devices: "devices", about: "version" } as const;
const shown = computed(() => (props.page === "profile" || props.page === "badges" || props.page === "admin" ? null : props.page));
const open = ref("");
watch(
  [() => props.page, () => props.subject] as const,
  () => {
    if (shown.value) open.value = props.subject || FIRST[shown.value];
  },
  { immediate: true }
);

const admin = ref<AdminView | null>(null);
watch(
  () => props.page,
  async (page) => {
    if (page === "admin") admin.value = await loadAdmin();
  },
  { immediate: true }
);

/** Every badge of the set, held or not. Shown-in counts live per conversation. */
const CATALOGUE = ["staff", "seniority", "mod", "system", "early", "bug_hunter", "contributor", "bug_hunter_lvl_2", "artist", "vip"];
const badgeCards = computed<BadgeCard[]>(() => {
  const held = new Set(dedupeBadgeArtwork(state.snapshot.badges).map((b) => (normalizeBadgeId(b) === "admin" ? "staff" : normalizeBadgeId(b))));
  return CATALOGUE.map((id) => ({
    id,
    // TODO(badges): needs core per-badge chat count (which chats show each badge); held badges read "Hidden everywhere" until then.
    state: id === "system" && !held.has(id) ? "reserved" : !held.has(id) ? "notHeld" : id === "seniority" ? "automatic" : "hidden",
    shownIn: 0,
  }));
});

const logoutError = ref("");
async function logout(): Promise<void> {
  logoutError.value = "";
  try {
    await session.logout();
    emit("closed");
  } catch (err) {
    logoutError.value = errorText(t, errorCode(err));
  }
}
</script>

<template>
  <component :is="PAGES[shown]" v-if="shown" :key="shown" v-model:open="open" @back="emit('back')" />
  <MePage v-else-if="page === 'profile'" :key="subject ?? ''" :subject="subject" @back="emit('back')" @invite="emit('invite')" @badges="emit('badges')" @ask-logout="emit('askLogout')" @closed="emit('closed')" />
  <SettingsPane v-else>
    <BadgesPage v-if="page === 'badges'" :badges="badgeCards" />
    <AdminPage v-else :view="admin" @action="(a) => void adminAction(a).catch(() => undefined)" />
  </SettingsPane>
  <Sheet :open="logoutAsked" role="alertdialog" :title="t('prefs.x.logoutAsk')" @close="emit('cancelLogout')">
    <p>{{ t("prefs.x.logoutBody") }}</p>
    <p v-if="logoutError" class="settings-block__error" role="alert">{{ logoutError }}</p>
    <template #actions>
      <Button variant="text" @click="emit('cancelLogout')">{{ t("shell.cancel") }}</Button>
      <Button variant="danger" data-settings-logout-yes @click="logout">{{ t("prefs.x.logoutYes") }}</Button>
    </template>
  </Sheet>
</template>
