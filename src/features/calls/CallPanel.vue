<script setup lang="ts">
/**
 * The call this tab shows: the IP notice before a first call, a refusal
 * when the browser cannot encrypt media, the pre-join screen, the incoming
 * ring, and the call stage (placed, running, ended).
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Sheet from "@/ui/m3/Sheet.vue";
import Button from "@/ui/m3/Button.vue";
import Checkbox from "@/ui/m3/Checkbox.vue";
import { errorText } from "@/shell/errors";
import { session } from "@/qxp2/store/session";
import { avatars } from "@/qxp2/store/avatars";
import { calls } from "./callStore";
import CallIncoming from "./CallIncoming.vue";
import CallPrejoin from "./CallPrejoin.vue";
import CallStage from "./CallStage.vue";
import { accentFor } from "@/features/chat/types";

const emit = defineEmits<{ /** Shows the conversation of the call. */ chat: [id: string] }>();
const { t } = useI18n();
const s = calls.state;
const dontShow = ref(false);

const contact = computed(() => session.state.snapshot.contacts.find((c) => c.conversation === s.conversation) ?? null);
const name = computed(() => {
  const group = session.state.snapshot.groups.find((g) => g.conversation === s.conversation);
  return (group ? group.name : contact.value?.displayName) || t("qxp2.unnamed");
});

// Only the conversation's own contact, found by the conversation and never by a
// name: group members name themselves and are linked to no contact.
const picture = computed(() => (contact.value && !contact.value.keyChanged ? avatars.of(contact.value.conversation) : ""));

const onStage = computed(() => s.phase === "outgoing" || s.phase === "connecting" || s.phase === "active" || s.phase === "ended");

const status = computed(() => {
  switch (s.phase) {
    case "incoming":
      return t(s.video ? "call.incoming.video" : "call.incoming.voice", { name: name.value });
    case "outgoing":
      return t("call.outgoing");
    case "connecting":
      return t("call.connecting");
    case "active":
      return t("call.active", { name: name.value });
    default:
      return "";
  }
});

const endedText = computed(() => {
  if (s.problem === "devices") return t("call.devices");
  if (s.problem) return errorText(t, s.problem);
  const end = s.ended;
  if (!end) return "";
  if (end.reason === "refused") return t(`call.refusal.${end.refusal}`);
  return t(`call.ended.${end.reason}`, { name: name.value });
});

const unsupportedText = computed(() => (s.support === "noWebrtc" ? t("call.unsupported.noWebrtc") : t("call.unsupported.noTransform")));

function confirmNotice(): void {
  calls.confirmNotice(dontShow.value);
  dontShow.value = false;
}
</script>

<template>
  <Sheet :open="s.phase === 'notice'" :title="t('call.ipNotice.title')" @close="calls.dismiss()">
    <p>{{ t("call.ipNotice.body") }}</p>
    <Checkbox v-model="dontShow" name="callIpNoticeHide">{{ t("call.ipNotice.dontShow") }}</Checkbox>
    <template #actions>
      <Button variant="text" @click="calls.dismiss()">{{ t("shell.cancel") }}</Button>
      <Button variant="filled" data-call-confirm @click="confirmNotice">{{ t("call.ipNotice.confirm") }}</Button>
    </template>
  </Sheet>

  <Sheet :open="s.phase === 'unsupported'" role="alertdialog" :title="t('call.unsupported.title')" @close="calls.dismiss()">
    <p role="alert" data-call-unsupported>{{ unsupportedText }}</p>
    <template #actions><Button variant="text" @click="calls.dismiss()">{{ t("m3.close") }}</Button></template>
  </Sheet>

  <CallPrejoin v-if="s.phase === 'prejoin'" :name="name" :src="picture" />
  <CallIncoming v-if="s.phase === 'incoming'" :name="name" :src="picture" :accent="accentFor(s.conversation ?? '')" :status="status" />
  <CallStage v-if="onStage" :name="name" :accent="accentFor(s.conversation ?? '')" :status="status" :ended-text="endedText" :contact="contact" :picture="picture" @chat="emit('chat', $event)" />
</template>
