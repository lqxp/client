<script setup lang="ts">
/** A poll for the group: a question, 2 to 10 answers, one or several choices. Votes are seen by the group. */
import { computed, ref, watch } from "vue";
import { emptyPoll, workField, workOf, type PollDraft } from "@/features/chat/chatWork";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import { POLL_OPTIONS_MAX, POLL_OPTIONS_MIN, pollDraftProblem } from "@/qxp2/store/groupRules";
import type { ConversationId, PollCreate } from "@/qxp2/protocol";
import Sheet from "@/ui/m3/Sheet.vue";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Switch from "@/ui/m3/Switch.vue";
import TextField from "@/ui/m3/TextField.vue";
import { add, close } from "@/ui/icons/symbols";

const props = defineProps<{ group: ConversationId }>();
const emit = defineEmits<{ sent: [] }>();
const { t } = useI18n();

/** The poll of this group while it is written: it waits there when another chat opens. */
const written = workField(() => props.group, "poll");
/** What the sheet shows: the last one stays while the sheet leaves. */
const poll = ref<PollDraft>(emptyPoll());
const touched = ref(false);
const busy = ref(false);
const error = ref("");

watch(
  written,
  (now) => {
    if (!now) return;
    poll.value = now;
    touched.value = false;
    error.value = "";
  },
  { immediate: true }
);

const draft = computed<PollCreate>(() => ({ question: poll.value.question.trim(), options: poll.value.options.map((o) => o.trim()).filter(Boolean), multi: poll.value.multi }));
const problem = computed(() => (touched.value ? pollDraftProblem(draft.value) : null));

async function send(): Promise<void> {
  touched.value = true;
  if (busy.value || pollDraftProblem(draft.value)) return;
  busy.value = true;
  error.value = "";
  const work = workOf(props.group);
  try {
    await groups.createPoll(props.group, draft.value);
    work.poll = null;
    emit("sent");
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Sheet :open="written !== null" :title="t('groups.poll.new')" @close="written = null">
    <form class="settings-block" novalidate data-poll-composer @submit.prevent="send">
      <TextField v-model="poll.question" :label="t('groups.poll.question')" autocomplete="off" data-poll-question />
      <h3 class="settings-block__label">{{ t("groups.poll.options") }}</h3>
      <div v-for="(option, i) in poll.options" :key="i" class="settings-block__pair">
        <TextField class="invite__grow" :model-value="option" :label="t('groups.poll.option', { n: String(i + 1) })" autocomplete="off" :data-poll-option="i" @update:model-value="(text: string) => poll.options.splice(i, 1, text)" />
        <IconButton v-if="poll.options.length > POLL_OPTIONS_MIN" :icon="close" :label="t('groups.poll.removeOption', { n: String(i + 1) })" @click="poll.options.splice(i, 1)" />
      </div>
      <Button v-if="poll.options.length < POLL_OPTIONS_MAX" variant="text" :icon="add" data-poll-add @click="poll.options.push('')">{{ t("groups.poll.addOption") }}</Button>
      <List :label="t('groups.poll.new')">
        <ListItem :headline="t('groups.poll.multiple')">
          <template #trailing>
            <Switch v-model="poll.multi" name="pollMulti"><span class="m3-visually-hidden">{{ t("groups.poll.multiple") }}</span></Switch>
          </template>
        </ListItem>
      </List>
      <p class="settings-block__hint">{{ t("shell.poll.signedVotes") }}</p>
      <p v-if="problem" class="settings-block__error" role="alert">{{ t(`groups.poll.problem.${problem}`) }}</p>
      <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
      <div class="settings-block__pair">
        <Button variant="text" @click="written = null">{{ t("shell.cancel") }}</Button>
        <Button variant="filled" type="submit" :disabled="busy" data-poll-send>{{ t("groups.poll.send") }}</Button>
      </div>
    </form>
  </Sheet>
</template>
