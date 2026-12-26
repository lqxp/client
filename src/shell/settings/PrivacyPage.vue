<script setup lang="ts">
/**
 * Confidentialité et sécurité: Standard or Maximum (which says all it changes
 * before it is applied, and resets every choice below), what a friend sees,
 * how long new messages stay, the lock, and who is verified or blocked.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import HugeBubbles from "@/features/settings/HugeBubbles.vue";
import type { Subject } from "@/features/settings/types";
import Avatar from "@/ui/Avatar.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import { lock, notVerified, timer, verifiedUser, visibility } from "@/ui/icons/symbols";
import Button from "@/ui/m3/Button.vue";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Switch from "@/ui/m3/Switch.vue";
import { errorCode } from "@/qxp2/client";
import type { ContactView, ExpiryTimer, PrivacyProfile } from "@/qxp2/protocol";
import { avatars } from "@/qxp2/store/avatars";
import { accentFor } from "@/features/chat/types";
import { conversations } from "@/qxp2/store/conversations";
import { session } from "@/qxp2/store/session";
import { errorText } from "@/shell/errors";
import SafetyNumberDialog from "@/shell/SafetyNumberDialog.vue";
import VaultSettings from "@/shell/VaultSettings.vue";
import LivePreview from "./LivePreview.vue";
import { useAccountSettings } from "./accountSettings";

const open = defineModel<string>("open", { required: true });
defineEmits<{ back: [] }>();
const { t } = useI18n();
const x = (key: string) => t(`prefs.x.${key}`);
const { view, busy, error, run, change } = useAccountSettings();
const asking = ref(false);

/** What Maximum sets, in the order the question lists it. */
const MAXIMUM_CHANGES = ["typing", "receipts", "timer", "download", "notify", "delay", "connections"] as const;
const TIMERS: readonly ExpiryTimer[] = ["min1", "min5", "hour1", "hour8", "day1", "week1", "week4", "off"];
const profile = computed(() => view.value?.account.profile ?? "standard");
const levels = computed(() => (["standard", "maximum"] as const).map((value) => ({ value, label: t(`shell.privacy.profiles.${value}`) })));
const timers = computed(() => TIMERS.map((value) => ({ value, label: value === "off" ? x("always") : t(`shell.privacy.timer.${value}`) })));
const contacts = computed(() => session.state.snapshot.contacts);
const known = computed(() => contacts.value.filter((c) => !c.blocked && c.state === "active"));
const refused = computed(() => contacts.value.filter((c) => c.blocked));
const subjects = computed<Subject[]>(() => [
  { id: "level", label: t(`shell.privacy.profiles.${profile.value}`), sheet: "slate", edge: "top", icon: notVerified },
  { id: "friend", label: x("friendSees"), sheet: "wine", edge: "top", icon: visibility },
  { id: "stay", label: x("stay"), sheet: "olive", edge: "bottom", icon: timer },
  { id: "lock", label: x("locks"), sheet: "steel", edge: "bottom", icon: lock },
  { id: "verify", label: x("verify"), sheet: "green", edge: "top", icon: verifiedUser },
]);

function chooseLevel(next: PrivacyProfile): void {
  if (next === "maximum") asking.value = profile.value !== "maximum";
  else if (profile.value !== "standard") void apply("standard");
}
async function apply(next: PrivacyProfile): Promise<void> {
  asking.value = false;
  await run(() => session.settings.applyProfile(next));
}

const nameOf = (c: ContactView) => c.displayName || t("qxp2.unnamed");
const comparing = ref<ContactView | null>(null);
/** The contact as the core has it now: its key can change while the dialog is open. */
const compared = computed(() => contacts.value.find((c) => c.conversation === comparing.value?.conversation) ?? null);
async function unblock(contact: ContactView): Promise<void> {
  error.value = "";
  try {
    await conversations.unblock(contact.conversation);
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  }
}
</script>

<template>
  <HugeBubbles v-model:open="open" page="privacy" sheet="green" :fill="open === 'friend'" :title="t('prefs.section.privacy')" :subjects="subjects" data-privacy-settings @back="$emit('back')">
    <template #level>
      <template v-if="view">
        <ChoiceGroup class="is-level" :model-value="view.account.profile" :options="levels" :label="t('shell.privacy.profile')" :disabled="busy" data-profile @update:model-value="chooseLevel" />
        <template v-if="profile === 'maximum'"><h3>{{ x("maxTitle") }}</h3><p>{{ x("max1") }}</p><p>{{ x("max2") }}</p><p>{{ x("max3") }}</p></template>
        <template v-else><p>{{ x("std1") }}</p><p>{{ x("std2") }}</p><p>{{ x("std3") }}</p></template>
      </template>
      <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    </template>
    <template #friend>
      <div class="huge__pair">
        <LivePreview v-if="view" :friend="{ read: view.account.readReceipts, typing: view.account.typing }" />
        <div v-if="view" class="huge__choices">
          <Switch name="readReceipts" :model-value="view.account.readReceipts" :disabled="busy" @update:model-value="change('readReceipts', $event)">{{ x("seesRead") }}</Switch>
          <Switch name="typing" :model-value="view.account.typing" :disabled="busy" @update:model-value="change('typing', $event)">{{ x("seesTyping") }}</Switch>
          <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
        </div>
      </div>
    </template>
    <template #stay>
      <h3>{{ x("stay") }}</h3>
      <ChoiceGroup v-if="view" :model-value="view.account.defaultTimer" :options="timers" :label="x('stay')" :disabled="busy" data-default-timer @update:model-value="change('defaultTimer', $event)" />
      <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    </template>
    <template #lock><VaultSettings /></template>
    <template #verify>
      <ul v-if="known.length" class="huge__people" data-safety-numbers>
        <li v-for="c in known" :key="c.conversation" :data-safety-number-of="c.conversation">
          <Avatar :name="nameOf(c)" :src="avatars.of(c.conversation)" :accent="accentFor(c.conversation)" size="md" />
          <bdi>{{ nameOf(c) }}</bdi>
          <IconButton v-if="c.verified" :icon="verifiedUser" :label="`${t('qxp2.verified')} : ${nameOf(c)}`" @click="comparing = c" />
          <button v-else type="button" class="huge-button is-main is-short" :aria-label="`${x('check')} : ${nameOf(c)}`" @click="comparing = c">{{ x("check") }}</button>
        </li>
      </ul>
      <p v-else>{{ t("shell.conversation.none") }}</p>
      <template v-if="refused.length">
        <h4>{{ x("blocked") }}</h4>
        <ul class="huge__people" data-blocked-people>
          <li v-for="c in refused" :key="c.conversation">
            <Avatar :name="nameOf(c)" :src="avatars.of(c.conversation)" :accent="accentFor(c.conversation)" size="md" />
            <bdi>{{ nameOf(c) }}</bdi>
            <button type="button" class="huge-button is-short" :aria-label="`${x('unblock')} : ${nameOf(c)}`" @click="unblock(c)">{{ x("unblock") }}</button>
          </li>
        </ul>
      </template>
      <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    </template>
  </HugeBubbles>

  <SafetyNumberDialog v-if="compared" :key="compared.conversation" open :contact="compared" @close="comparing = null" />
  <Sheet :open="asking" role="alertdialog" :title="x('maxAsk')" data-privacy-confirm @close="asking = false">
    <ul class="settings-ask">
      <li v-for="item in MAXIMUM_CHANGES" :key="item">{{ t(`shell.privacy.maximumChanges.${item}`) }}</li>
    </ul>
    <template #actions>
      <Button variant="text" @click="asking = false">{{ t("shell.cancel") }}</Button>
      <Button :disabled="busy" data-privacy-maximum @click="apply('maximum')">{{ x("maxYes") }}</Button>
    </template>
  </Sheet>
</template>
