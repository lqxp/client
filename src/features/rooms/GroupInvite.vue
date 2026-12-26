<script setup lang="ts">
/**
 * Invite to a group: a link with its uses, approval and lifetime, then the
 * link as a QR code and as text, and the open links. A use counts only once
 * a request is accepted. A link is shown once, while this page is open; each
 * open one (uses, last day, approval) can be revoked.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import type { ConversationId, InviteId } from "@/qxp2/protocol";
import { dateFormat } from "@/utils/intl";
import Switch from "@/ui/m3/Switch.vue";
import QrCode from "@/ui/QrCode.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { contentCopy, link as linkIcon } from "@/ui/icons/symbols";
import PieceList from "./PieceList.vue";

const props = defineProps<{ group: ConversationId; colour?: string | undefined }>();
const { t, locale } = useI18n();

const detail = computed(() => groups.state.detail[props.group]);

const uses = ref(1);
const days = ref(1);
/** A group anyone with a link joins needs no answer. */
const approval = ref(detail.value?.policy.join !== "open");
const link = ref("");
const busy = ref(false);
const error = ref("");
const notice = ref("");

const USES = [1, 5, 25, 0] as const;
const usesOptions = computed(() => USES.map((value) => ({ value, label: value === 0 ? t("groups.invite.usesAny") : String(value) })));
const dayOptions = computed(() => [
  { value: 1, label: t("groups.invite.day1") },
  { value: 7, label: t("groups.invite.week1") }
]);


async function create(): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    link.value = await groups.invite(props.group, uses.value, approval.value, days.value);
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(link.value);
    notice.value = t("qxp2.invite.copied");
  } catch {
    notice.value = t("qxp2.invite.copyFailed");
  }
}

const DAY_MS = 86_400_000;
const lastDay = (day: number): string => dateFormat(locale.value, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(day * DAY_MS));

async function revoke(invite: InviteId): Promise<void> {
  error.value = "";
  notice.value = "";
  try {
    await groups.change(props.group, { kind: "revokeLink", invite });
    notice.value = t("groups.invite.revoked");
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  }
}

</script>

<template>
  <div class="group-pane" data-group-invite>
    <template v-if="link">
      <div class="group-code"><QrCode :value="link" :label="t('groups.invite.qr')" :colour="colour" /></div>
      <textarea class="group-field is-link" :value="link" :aria-label="t('groups.invite.link')" rows="1" readonly data-group-invite-link></textarea>
      <button type="button" class="huge-button is-main m3-interactive" @click="copy"><MaterialSymbol class="m3-icon" :icon="contentCopy" />{{ t("qxp2.invite.copy") }}</button>
      <button type="button" class="huge-button m3-interactive" :disabled="busy" @click="link = ''">{{ t("groups.invite.again") }}</button>
    </template>
    <template v-else>
      <h3 class="group-pane__label">{{ t("groups.invite.uses") }}</h3>
      <PieceList across :options="usesOptions" :label="t('groups.invite.uses')" :chosen="uses" @choose="(value) => (uses = value)" />
      <h3 class="group-pane__label">{{ t("groups.invite.expiry") }}</h3>
      <PieceList across :options="dayOptions" :label="t('groups.invite.expiry')" :chosen="days" @choose="(value) => (days = value)" />
      <Switch v-model="approval" name="inviteApproval">{{ t("groups.invite.approval") }}</Switch>
      <button type="button" class="huge-button is-main m3-interactive" :disabled="busy" data-group-invite-create @click="create"><MaterialSymbol class="m3-icon" :icon="linkIcon" />{{ t("groups.invite.create") }}</button>
    </template>
    <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    <p v-if="notice" class="group-pane__text" role="status">{{ notice }}</p>
    <section v-if="detail?.links.length" class="group-links" :aria-label="t('groups.invite.links')" data-invite-links>
      <h3 class="group-pane__label">{{ t("groups.invite.links") }}</h3>
      <div v-for="l in detail.links" :key="l.invite" class="group-links__one" data-invite-link-row>
        <span class="group-links__words"><span>{{ l.uses === 0 ? t("groups.invite.linkUnlimited", { used: String(l.used) }) : t("groups.invite.linkUses", { used: String(l.used), uses: String(l.uses) }) }}</span><small>{{ [t("groups.invite.linkUntil", { date: lastDay(l.expiresDay) }), l.approval ? t("groups.invite.linkApproval") : ""].filter(Boolean).join(", ") }}</small></span>
        <button type="button" class="huge-button is-short m3-interactive" :aria-label="t('groups.invite.revokeName', { date: lastDay(l.expiresDay) })" data-invite-revoke @click="revoke(l.invite)">{{ t("groups.invite.revoke") }}</button>
      </div>
    </section>
  </div>
</template>
