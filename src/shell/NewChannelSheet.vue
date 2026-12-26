<script setup lang="ts">
/**
 * The two ways to get a channel, in one bottom sheet: follow one by its link,
 * or create your own. Creating costs one of the two creations of the day; the
 * core says when they are used up. While the call runs the sheet says so, and
 * on success it closes and the channel opens.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { channel } from "@/qxp2/store/channel";
import { byteLength, isChannelLink, MAX_DESCRIPTION_BYTES, MAX_FOLLOWED, MAX_NAME_BYTES } from "@/qxp2/store/channelRules";
import { channelErrorText } from "./errors";
import Sheet from "@/ui/m3/Sheet.vue";
import Button from "@/ui/m3/Button.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Progress from "@/ui/m3/Progress.vue";
import Switch from "@/ui/m3/Switch.vue";
import TextField from "@/ui/m3/TextField.vue";
import { v1Scope } from "@/config/v1Scope";
import { add, link as linkSymbol } from "@/ui/icons/symbols";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: []; opened: [id: string] }>();
const { t } = useI18n();

type Step = "choose" | "follow" | "create";
const step = ref<Step>("choose");
const link = ref("");
const name = ref("");
const description = ref("");
const listed = ref(false);
const busy = ref(false);
const error = ref("");

const title = computed(() => t(step.value === "follow" ? "shell.channel.followTitle" : step.value === "create" ? "shell.channel.createTitle" : "shell.channel.newTitle"));
const full = computed(() => channel.state.followed.length >= MAX_FOLLOWED);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    step.value = "choose";
    link.value = "";
    name.value = "";
    description.value = "";
    listed.value = false;
    busy.value = false;
    error.value = "";
  }
);

function go(to: Step): void {
  error.value = full.value ? t("shell.channel.tooMany") : "";
  step.value = to;
}

async function follow(): Promise<void> {
  if (busy.value) return;
  if (!isChannelLink(link.value)) {
    error.value = t("shell.channel.notALink");
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    const id = await channel.follow(link.value.trim());
    channel.notify(t("shell.channel.followed", { name: channel.state.followed.find((c) => c.channel === id)?.name ?? t("shell.channel.new") }));
    emit("opened", id);
  } catch (err) {
    error.value = channelErrorText(t, errorCode(err), "follow");
  } finally {
    busy.value = false;
  }
}

async function create(): Promise<void> {
  if (busy.value) return;
  const shown = name.value.trim();
  if (!shown) {
    error.value = t("shell.channel.nameRequired");
    return;
  }
  if (byteLength(shown) > MAX_NAME_BYTES) {
    error.value = t("shell.channel.nameTooLong");
    return;
  }
  if (byteLength(description.value) > MAX_DESCRIPTION_BYTES) {
    error.value = t("shell.channel.descriptionTooLong");
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    const id = await channel.create(shown, description.value.trim(), v1Scope.kerDirectory && listed.value);
    channel.notify(t("shell.channel.created", { name: shown }));
    emit("opened", id);
  } catch (err) {
    error.value = channelErrorText(t, errorCode(err), "create");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Sheet :open="open" :title="title" @close="emit('close')">
    <List v-if="step === 'choose'" :label="t('shell.channel.newTitle')">
      <ListItem :headline="t('shell.channel.newFollow')" :supporting="t('shell.channel.newFollowHint')" :icon="linkSymbol" tone="tertiary" interactive chevron data-channel-follow-open @click="go('follow')" />
      <ListItem :headline="t('shell.channel.newCreate')" :supporting="t('shell.channel.newCreateHint')" :icon="add" tone="primary" interactive chevron data-channel-create-open @click="go('create')" />
    </List>
    <form v-else-if="step === 'follow'" class="settings-block" novalidate data-channel-follow @submit.prevent="follow">
      <TextField v-model="link" :label="t('shell.channel.link')" :supporting="t('shell.channel.linkHint')" :counter="false" data-channel-link />
      <div v-if="busy" class="settings-block" role="status" data-channel-pending>
        <p class="settings-block__hint">{{ t("shell.channel.following") }}</p>
        <Progress :label="t('shell.channel.following')" />
      </div>
      <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
      <div class="settings-block__pair">
        <Button variant="text" @click="step = 'choose'">{{ t("shell.channel.sheetBack") }}</Button>
        <Button variant="filled" type="submit" :disabled="busy || !link.trim() || full" data-channel-follow-submit>{{ t("shell.channel.followSubmit") }}</Button>
      </div>
    </form>
    <form v-else class="settings-block" novalidate data-channel-create @submit.prevent="create">
      <TextField v-model="name" :label="t('shell.channel.name')" :supporting="t('shell.channel.nameHint')" :counter="false" data-channel-name />
      <TextField v-model="description" :label="t('shell.channel.description')" :rows="3" :counter="false" data-channel-description />
      <List v-if="v1Scope.kerDirectory" :label="t('shell.channel.listed')">
        <ListItem :headline="t('shell.channel.listed')" :supporting="t('shell.channel.listedHint')">
          <template #trailing><Switch v-model="listed" name="channel-listed"><span class="m3-visually-hidden">{{ t("shell.channel.listed") }}</span></Switch></template>
        </ListItem>
      </List>
      <div v-if="busy" class="settings-block" role="status" data-channel-pending>
        <p class="settings-block__hint">{{ t("shell.channel.creating") }}</p>
        <Progress :label="t('shell.channel.creating')" />
      </div>
      <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
      <div class="settings-block__pair">
        <Button variant="text" @click="step = 'choose'">{{ t("shell.channel.sheetBack") }}</Button>
        <Button variant="filled" type="submit" :disabled="busy || !name.trim() || full" data-channel-create-submit>{{ t("shell.channel.createSubmit") }}</Button>
      </div>
    </form>
  </Sheet>
</template>
