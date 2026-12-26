<script setup lang="ts">
/**
 * The group's picture, name and description. Who may manage its policy
 * changes the picture and the description; the others read them. The
 * image is cropped, resized and re-encoded on this device like a profile
 * picture (no metadata survives); the core checks both again, and every
 * member's app checks our right before showing the change.
 */
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { shownAccount } from "@/qxp2/store/shown";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import { avatarUrl } from "@/qxp2/store/avatars";
import { MAX_GROUP_DESCRIPTION_BYTES, type ConversationId } from "@/qxp2/protocol";
import { AvatarImageError, encodeAvatar } from "@/features/profile/avatarImage";
import { accentFor } from "@/features/chat/types";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import NoticeCard from "@/shell/NoticeCard.vue";
import Button from "@/ui/m3/Button.vue";
import { deleteSymbol, edit } from "@/ui/icons/symbols";

const props = defineProps<{ group: ConversationId }>();
const { t } = useI18n();
const input = useTemplateRef<HTMLInputElement>("input");

const about = computed(() => groups.state.detail[props.group]?.about);
const name = computed(() => groups.groupOf(props.group)?.name || "?");
const description = ref("");
/** `undefined`: the image stays; `null`: removed; bytes: the new one. */
const image = ref<{ bytes: Uint8Array; url: string } | null | undefined>(undefined);
const busy = ref(false);
const error = ref("");
const done = ref(false);

const tooLong = computed(() => new TextEncoder().encode(description.value.trim()).length > MAX_GROUP_DESCRIPTION_BYTES);
const shown = computed(() => (image.value === undefined ? groups.imageOf(props.group) : (image.value?.url ?? "")));
const hasImage = computed(() => (image.value === undefined ? (about.value?.hasImage ?? false) : image.value !== null));

function dropPicked(): void {
  if (image.value) URL.revokeObjectURL(image.value.url);
  image.value = undefined;
}

/** What is written stays while the group's details are read again. */
watch(
  () => about.value?.description ?? "",
  (now, before) => {
    if (before === undefined || description.value === before) description.value = now;
  },
  { immediate: true }
);
const changed = computed(() => image.value !== undefined || description.value.trim() !== (about.value?.description ?? ""));
const refusedBy = computed(() => {
  const by = groups.state.refusedBy[props.group];
  return by ? (groups.nameOf(props.group, by) ?? t("groups.someone")) : "";
});
onBeforeUnmount(dropPicked);

async function picked(event: Event): Promise<void> {
  const target = event.target;
  const file = target instanceof HTMLInputElement ? target.files?.[0] : undefined;
  if (target instanceof HTMLInputElement) target.value = "";
  if (!file) return;
  error.value = "";
  busy.value = true;
  try {
    const bytes = await encodeAvatar(file);
    dropPicked();
    image.value = { bytes, url: avatarUrl(bytes) };
  } catch (err) {
    error.value = err instanceof AvatarImageError ? t(`shell.avatar.error.${err.reason}`) : t("shell.avatar.error.unreadable");
  } finally {
    busy.value = false;
  }
}

function removeImage(): void {
  dropPicked();
  image.value = null;
}

async function save(): Promise<void> {
  if (tooLong.value || !changed.value) return;
  done.value = false;
  const account = shownAccount();
  busy.value = true;
  error.value = "";
  try {
    const text = description.value.trim();
    if (text !== (about.value?.description ?? "")) await groups.change(props.group, { kind: "description", description: text }, account);
    if (image.value !== undefined) await groups.change(props.group, { kind: "image", image: image.value?.bytes ?? null }, account);
    dropPicked();
    done.value = true;
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <form class="group-pane" data-group-about @submit.prevent="save">
    <NoticeCard v-if="refusedBy" role="status" data-group-refused>
      <p>{{ t("groups.notice.refused", { name: refusedBy }) }}</p>
      <template #actions><Button variant="text" @click="groups.dismissRefused(group)">{{ t("groups.notice.ok") }}</Button></template>
    </NoticeCard>
    <div class="group-picture" :data-group-about-preview="shown ? 'image' : 'initials'">
      <Avatar class="group-picture__face" :name="name" :accent="accentFor(group)" :src="shown" square :data-group-image="shown ? 'image' : about?.hasImage ? 'loading' : 'initials'" />
      <template v-if="about?.mayEdit">
        <input ref="input" class="m3-visually-hidden" type="file" accept="image/*" tabindex="-1" aria-hidden="true" data-group-image-input @change="picked" />
        <button type="button" class="group-picture__edit m3-interactive" :aria-label="hasImage ? t('shell.avatar.change') : t('shell.avatar.choose')" :disabled="busy" data-group-image-pick @click="input?.click()"><MaterialSymbol class="m3-icon" :icon="edit" /></button>
      </template>
    </div>
    <template v-if="about?.mayEdit">
      <button v-if="hasImage" type="button" class="huge-row m3-interactive" :disabled="busy" data-group-image-remove @click="removeImage"><MaterialSymbol class="m3-icon" :icon="deleteSymbol" /><span class="huge-row__label">{{ t("shell.avatar.remove") }}</span></button>
      <label class="group-pane__label" for="group-description">{{ t("groups.about.description") }}</label>
      <textarea id="group-description" v-model="description" class="group-field" rows="1" :maxlength="MAX_GROUP_DESCRIPTION_BYTES" :aria-invalid="tooLong || undefined" :aria-describedby="tooLong ? 'group-description-error' : undefined" :disabled="busy" data-group-description-field></textarea>
      <p v-if="tooLong" id="group-description-error" class="huge__error" data-sheet="red" role="alert">{{ t("groups.about.tooLong", { max: String(MAX_GROUP_DESCRIPTION_BYTES) }) }}</p>
      <p v-if="error" class="huge__error" data-sheet="red" role="alert" data-group-about-error>{{ error }}</p>
      <button type="submit" class="huge-button is-main m3-interactive" :disabled="busy || tooLong" data-group-about-save>{{ busy ? t("groups.about.saving") : t("groups.save") }}</button>
      <span class="m3-visually-hidden" role="status">{{ done && !changed ? t("groups.page.saved") : "" }}</span>
    </template>
    <p v-else-if="about?.description" class="group-pane__text" data-group-description>{{ about.description }}</p>
    <p v-else-if="about" class="group-pane__text is-quiet">{{ t("groups.about.none") }}</p>
  </form>
</template>
