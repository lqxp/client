<script setup lang="ts">
/** Notifications: whether this device shows any, and the chats kept silent. */
import { computed, onMounted, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import HugeBubbles from "@/features/settings/HugeBubbles.vue";
import type { Subject } from "@/features/settings/types";
import Avatar from "@/ui/Avatar.vue";
import { notifications, notificationsOff } from "@/ui/icons/symbols";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import { errorCode } from "@/qxp2/client";
import { conversations } from "@/qxp2/store/conversations";
import { session } from "@/qxp2/store/session";
import { shownAccount } from "@/qxp2/store/shown";
import { conversationId as parseConversationId } from "@/qxp2/decode";
import { errorText } from "@/shell/errors";
import { askPermission } from "@/shell/notifications";
import { useAccountSettings } from "./accountSettings";
import { onPhone } from "./onPhone";

const open = defineModel<string>("open", { required: true });
defineEmits<{ back: [] }>();
const { t } = useI18n();
const x = (key: string) => t(`prefs.x.${key}`);
const { view, busy, error, run } = useAccountSettings();
const blocked = ref(false);
/** Which chats are silent is in each one's own settings. */
const muted = ref(new Set<string>());
const silent = computed(() => conversations.summaries.value.filter((c) => muted.value.has(c.id)));
onMounted(async () => {
  const account = shownAccount();
  const now = Date.now();
  await Promise.all(conversations.summaries.value.map(async ({ id }) => {
    const until = (await conversations.settingsOf(parseConversationId(id), account).catch(() => null))?.mutedUntilMs;
    if (until !== undefined && until > now) muted.value.add(id);
  }));
});
const shows = computed(() => (view.value?.device.notificationsEnabled && view.value.account.notify !== "off" ? "new" : "none"));
const options = computed(() => [{ value: "new", label: x("newMessage") }, { value: "none", label: x("nothing") }]);
const subjects = computed<Subject[]>(() => [
  { id: "show", label: shows.value === "new" ? x("newMessage") : x("nothing"), sheet: "gold", edge: "top", icon: notifications },
  { id: "silent", label: x("silence"), sheet: "slate", edge: "bottom", icon: notificationsOff },
]);

/** Turning them on asks the browser first: this press is the gesture it needs. */
async function show(on: boolean): Promise<void> {
  const current = view.value;
  if (!current) return;
  const account = shownAccount();
  blocked.value = false;
  // Busy from the press until the setting is stored, the browser's question included.
  await run(async () => {
    if (on && !(await askPermission())) {
      blocked.value = true;
      return current;
    }
    const next = await session.settings.setDevice({ ...current.device, notificationsEnabled: on }, account);
    return on && next.account.notify === "off" ? session.settings.set({ ...next.account, notify: "newMessageOnly" }, account) : next;
  });
}

async function unmute(id: string): Promise<void> {
  error.value = "";
  try {
    const chat = parseConversationId(id);
    const account = shownAccount();
    const { mutedUntilMs: _was, ...kept } = await conversations.settingsOf(chat, account);
    await conversations.setSettings(chat, kept, account);
    muted.value.delete(id);
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  }
}
</script>

<template>
  <HugeBubbles v-model:open="open" page="notifications" sheet="gold" :title="t('prefs.section.notifications')" :subjects="subjects" @back="$emit('back')">
    <template #show>
      <h3>{{ x(onPhone ? "showsPhone" : "showsComputer") }}</h3>
      <ChoiceGroup v-if="view" :model-value="shows" :options="options" :label="x(onPhone ? 'showsPhone' : 'showsComputer')" :disabled="busy" data-device-notifications @update:model-value="show($event === 'new')" />
      <div v-if="blocked" class="huge__choices" role="alert" data-notifications-blocked>
        <p>{{ x("siteBlocked") }}</p>
        <button type="button" class="huge-button is-main" :disabled="busy" @click="show(true)">{{ x("allow") }}</button>
      </div>
      <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    </template>
    <template #silent>
      <h3>{{ x("silence") }}</h3>
      <ul v-if="silent.length" class="huge__people">
        <li v-for="chat in silent" :key="chat.id">
          <Avatar :name="chat.title" :src="chat.avatarSrc" :accent="chat.accent" :square="chat.kind === 'group'" size="md" />
          <bdi>{{ chat.title }}</bdi>
          <IconButton :icon="notificationsOff" :label="`${x('unmute')} : ${chat.title}`" :data-unmute="chat.id" @click="unmute(chat.id)" />
        </li>
      </ul>
      <p v-else>{{ x("noOne") }}</p>
      <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    </template>
  </HugeBubbles>
</template>
