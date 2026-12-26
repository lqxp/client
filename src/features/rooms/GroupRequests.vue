<script setup lang="ts">
/** Who waits to join: one answer each, and both answers for all once there are several. */
import { computed, nextTick, ref, useTemplateRef } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { shownAccount } from "@/qxp2/store/shown";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import type { ConversationId } from "@/qxp2/protocol";
import { accentFor } from "@/features/chat/types";
import Avatar from "@/ui/Avatar.vue";

const props = defineProps<{ group: ConversationId }>();
const { t } = useI18n();
const waiting = computed(() => groups.state.detail[props.group]?.requests ?? []);
const busy = ref(false);
const error = ref("");
const root = useTemplateRef<HTMLElement>("root");

/** One decision each, in order; the first refusal stops the run and those behind it stay. */
async function answer(requests: readonly string[], accept: boolean): Promise<void> {
  if (busy.value) return;
  const account = shownAccount();
  error.value = "";
  busy.value = true;
  try {
    for (const request of requests) await groups.change(props.group, { kind: "decide", request, accept }, account);
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
  // The answered row leaves with its focused button: the next one takes the focus, else the line (GroupPage).
  await nextTick();
  root.value?.querySelector<HTMLElement>("[data-approve]")?.focus();
}
const all = (accept: boolean): Promise<void> => answer(waiting.value.map((r) => r.request), accept);
</script>

<template>
  <div ref="root" class="group-pane">
    <p v-if="error" class="huge__error" data-sheet="red" role="alert">{{ error }}</p>
    <ul class="group-requests" :aria-label="t('groups.page.requests')">
      <li v-for="r in waiting" :key="r.request" class="group-request" data-join-request>
        <Avatar class="group-request__face" :name="r.displayName" :accent="accentFor(r.request)" />
        <span class="group-request__words"><bdi class="group-request__name">{{ r.displayName }}</bdi><span class="group-request__says">{{ t("groups.invite.wantsToJoin") }}</span></span>
        <span class="group-joined">
          <button type="button" class="group-joined__one m3-interactive m3-ring-in" :aria-label="t('groups.invite.denyName', { name: r.displayName })" :aria-disabled="busy || undefined" data-deny @click="answer([r.request], false)">{{ t("groups.invite.deny") }}</button>
          <button type="button" class="group-joined__one is-yes m3-interactive m3-ring-in" :class="{ 'is-main': waiting.length === 1 }" :aria-label="t('groups.invite.approveName', { name: r.displayName })" :aria-disabled="busy || undefined" data-approve @click="answer([r.request], true)">{{ t("groups.invite.approve") }}</button>
        </span>
      </li>
    </ul>
    <div v-if="waiting.length > 1" class="group-pair" data-join-requests-all>
      <button type="button" class="huge-button m3-interactive" :disabled="busy" data-deny-all @click="all(false)">{{ t("groups.invite.denyAll") }}</button>
      <button type="button" class="huge-button is-main m3-interactive" :disabled="busy" data-approve-all @click="all(true)">{{ t("groups.invite.approveAll") }}</button>
    </div>
  </div>
</template>
