<script setup lang="ts">
/**
 * Settings of one conversation. They only take away from the account's:
 * typing is sent here when both switches are on. The contact key of this
 * conversation can be changed here, after a sheet that says what follows.
 */
import { computed, ref, watch } from "vue";
import { dateFormat } from "@/utils/intl";
import { useI18n } from "@/composables/useI18n";
import Sheet from "@/ui/m3/Sheet.vue";
import MenuSelect from "@/ui/m3/MenuSelect.vue";
import Button from "@/ui/m3/Button.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Switch from "@/ui/m3/Switch.vue";
import { key } from "@/ui/icons/symbols";
import { conversations } from "@/qxp2/store/conversations";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import type { ContactView, ConversationPrefs, NotifyDetail, ProfileSharing } from "@/qxp2/protocol";
import { errorText } from "@/shell/errors";
import NoticeCard from "@/shell/NoticeCard.vue";
import BadgeChoice from "@/ui/BadgeChoice.vue";

const props = defineProps<{ open: boolean; contact: ContactView }>();
const emit = defineEmits<{ close: [] }>();
const { t, locale } = useI18n();

const current = ref<ConversationPrefs | null>(null);
/** Badges this device shows the contact; `null` until read. */
const shown = ref<string[] | null>(null);
const busy = ref(false);
const error = ref("");
const confirmingRotate = ref(false);
const rotating = ref(false);
const rotateError = ref("");
const rotated = ref(false);
const name = computed(() => props.contact.displayName || t("qxp2.unnamed"));
/** The Maximum profile shows "New message" only, whatever a conversation asks; read on each opening. */
const maximum = ref(false);

const HOUR_MS = 3_600_000;
/** Mute choices, as durations from now (`0`: not muted). */
const MUTES = [0, HOUR_MS, 8 * HOUR_MS, 7 * 24 * HOUR_MS] as const;
/** Labels in the order of `MUTES`. */
const MUTE_KEYS = ["shell.conversationSettings.mute.off", "shell.conversationSettings.mute.hour1", "shell.conversationSettings.mute.hour8", "shell.conversationSettings.mute.week1"] as const;
const muteOptions = computed(() => MUTES.map((value, i) => ({ value, label: t(MUTE_KEYS[i] ?? MUTE_KEYS[0]) })));

const mutedUntil = computed(() => {
  const until = current.value?.mutedUntilMs;
  if (until === undefined || until <= Date.now()) return "";
  return dateFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }).format(new Date(until));
});

async function run(action: () => Promise<ConversationPrefs>): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    current.value = await action();
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

watch(
  [() => props.open, () => props.contact.conversation] as const,
  ([open, id]) => {
    rotated.value = false;
    rotateError.value = "";
    confirmingRotate.value = false;
    if (!open) return;
    void run(() => conversations.settingsOf(id));
    session.settings.get().then(
      (v) => (maximum.value = v.account.profile === "maximum"),
      (err: unknown) => (error.value = errorText(t, errorCode(err)))
    );
    shown.value = null;
    conversations.badges(id).then(
      (b) => (shown.value = b?.shown ?? null),
      (err: unknown) => (error.value = errorText(t, errorCode(err)))
    );
  },
  { immediate: true }
);

/** Bumped after each save: the switch is drawn again from what is saved, also after a failed save. */
const typingDrawn = ref(0);
function setTyping(on: boolean): void {
  const settings = current.value;
  if (!settings) return;
  void run(() => conversations.setSettings(props.contact.conversation, { ...settings, typing: on })).then(() => {
    typingDrawn.value += 1;
  });
}

const sharingOptions = computed(() => [
  { value: "full" as const, label: t("profileEditor.sharing.full") },
  { value: "nameOnly" as const, label: t("profileEditor.sharing.nameOnly") }
]);
function setSharing(value: ProfileSharing): void {
  const settings = current.value;
  if (settings) void run(() => conversations.setSettings(props.contact.conversation, { ...settings, profile: value }));
}

const DETAILS: readonly NotifyDetail[] = ["hidden", "sender", "senderAndText"];
const detailOptions = computed(() => DETAILS.map((value) => ({ value, label: t(`shell.conversationSettings.detail.${value}`) })));
function setDetail(value: string | number): void {
  const settings = current.value;
  const detail = DETAILS.find((d) => d === value);
  if (settings && detail) void run(() => conversations.setSettings(props.contact.conversation, { ...settings, notifyDetail: detail }));
}

async function setBadge(badge: string, show: boolean): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    shown.value = (await conversations.setBadge(props.contact.conversation, badge, show)).shown;
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

function setMute(value: string | number): void {
  const settings = current.value;
  const duration = MUTES.find((m) => m === value);
  if (!settings || duration === undefined) return;
  const { mutedUntilMs: _was, ...kept } = settings;
  const next: ConversationPrefs = duration === 0 ? kept : { ...kept, mutedUntilMs: Date.now() + duration };
  void run(() => conversations.setSettings(props.contact.conversation, next));
}

async function rotate(): Promise<void> {
  rotating.value = true;
  rotateError.value = "";
  try {
    await conversations.rotateKey(props.contact.conversation);
    rotated.value = true;
    confirmingRotate.value = false;
  } catch (err) {
    const code = errorCode(err);
    rotateError.value = code === "unsupported" ? t("shell.conversationSettings.rotate.unavailable") : errorText(t, code);
  } finally {
    rotating.value = false;
  }
}
</script>

<template>
  <Sheet :open="open" :title="t('shell.conversationSettings.title', { name: contact.displayName || t('qxp2.unnamed') })" @close="emit('close')">
    <List v-if="current" segmented :label="t('shell.conversationSettings.title', { name: contact.displayName || t('qxp2.unnamed') })" data-conversation-settings>
      <ListItem :headline="t('shell.conversationSettings.typing')" :supporting="t('shell.conversationSettings.typingHint')">
        <template #trailing>
          <Switch :key="typingDrawn" name="conversationTyping" :model-value="current.typing" :disabled="busy" @update:model-value="setTyping"><span class="m3-visually-hidden">{{ t("shell.conversationSettings.typing") }}</span></Switch>
        </template>
      </ListItem>
      <ListItem :headline="t('profileEditor.sharing.label')" :supporting="t('profileEditor.sharing.hint', { name })">
        <template #trailing>
          <MenuSelect :model-value="current.profile ?? 'full'" :options="sharingOptions" :label="t('profileEditor.sharing.label')" :disabled="busy" data-profile-sharing @update:model-value="setSharing" />
        </template>
      </ListItem>
      <ListItem :headline="t('shell.conversationSettings.muteLabel')" :supporting="mutedUntil ? t('shell.conversationSettings.mutedUntil', { time: mutedUntil }) : t('shell.conversationSettings.notMuted')" data-muted-until>
        <template #trailing>
          <MenuSelect :model-value="0" :options="muteOptions" :label="t('shell.conversationSettings.muteLabel')" :disabled="busy" @update:model-value="setMute" />
        </template>
      </ListItem>
      <ListItem :headline="t('shell.conversationSettings.detailLabel')" :supporting="maximum ? t('shell.conversationSettings.detailMaximum') : t('shell.conversationSettings.detailHint')" data-notify-detail>
        <template #trailing>
          <MenuSelect
            :model-value="maximum ? 'hidden' : (current.notifyDetail ?? 'hidden')"
            :options="detailOptions"
            :label="t('shell.conversationSettings.detailLabel')"
            :disabled="busy || maximum"
            @update:model-value="setDetail"
          />
        </template>
      </ListItem>
    </List>
    <BadgeChoice v-if="shown" :id="contact.conversation" :hint="t('shell.badgeChoice.hint', { name: contact.displayName || t('qxp2.unnamed') })" :shown="shown" :busy="busy" @toggle="setBadge" />
    <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
    <section v-if="contact.state === 'active'" class="badge-choice" aria-labelledby="conversation-key" data-rotate-key>
      <h3 id="conversation-key" class="badge-choice__title">{{ t("shell.conversationSettings.rotate.label") }}</h3>
      <p class="settings-block__hint">{{ t("shell.conversationSettings.rotate.hint") }}</p>
      <NoticeCard v-if="confirmingRotate" :title="t('shell.conversationSettings.rotate.confirmTitle')" role="group" data-rotate-confirm>
        <p>{{ t("shell.conversationSettings.rotate.confirmBody") }}</p>
        <p>{{ t("shell.conversationSettings.rotate.confirmPeer", { name }) }}</p>
        <p v-if="rotateError" class="settings-block__error" role="alert">{{ rotateError }}</p>
        <template #actions>
          <Button variant="text" :disabled="rotating" @click="confirmingRotate = false">{{ t("shell.cancel") }}</Button>
          <Button variant="filled" :disabled="rotating" @click="rotate">{{ t("shell.conversationSettings.rotate.confirmYes") }}</Button>
        </template>
      </NoticeCard>
      <Button v-else variant="tonal" :icon="key" :disabled="rotating" @click="confirmingRotate = true">{{ t("shell.conversationSettings.rotate.open") }}</Button>
      <p v-if="rotated" class="settings-block__hint" role="status" data-rotate-sent>{{ t("shell.conversationSettings.rotate.sent", { name }) }}</p>
    </section>
  </Sheet>
</template>
