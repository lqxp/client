<script setup lang="ts">
/**
 * Join a group by link, under a name only that group sees. With approval the
 * request waits for an admin; the group appears once accepted. While the
 * request leaves (about a second: the core fetches the invite and deposits
 * the request), the sheet says so at once. A pasted link shows its group
 * first (title, kind, approval, last day): one read of the link's card, once
 * per link.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { dateFormat } from "@/utils/intl";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import { isGroupLink } from "@/qxp2/store/groupRules";
import type { GroupLinkPreview } from "@/qxp2/protocol";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Button from "@/ui/m3/Button.vue";
import Progress from "@/ui/m3/Progress.vue";
import TextField from "@/ui/m3/TextField.vue";

const props = withDefaults(defineProps<{ open: boolean; initialLink?: string }>(), { initialLink: "" });
const emit = defineEmits<{ close: [] }>();
const { t, locale } = useI18n();

const link = ref("");
const name = ref("");
const sent = ref("");
const busy = ref(false);
const error = ref("");
const preview = ref<GroupLinkPreview | null>(null);
/** The link the preview (or its error) belongs to: each link is read once. */
let previewed = "";

watch(link, (value) => {
  const trimmed = value.trim();
  if (trimmed === previewed) return;
  preview.value = null;
  if (!isGroupLink(trimmed)) return;
  previewed = trimmed;
  groups.preview(trimmed).then(
    (p) => {
      if (previewed === trimmed) preview.value = p;
    },
    (err) => {
      if (previewed !== trimmed) return;
      const code = errorCode(err);
      error.value = code === "notFound" ? t("groups.join.dead") : errorText(t, code);
    }
  );
});

const previewLine = computed(() => {
  const p = preview.value;
  if (!p) return "";
  const until = dateFormat(locale.value, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(p.expiresDay * 86_400_000));
  return [t(`groups.kind.${p.kind}`), t(p.approval ? "groups.join.approvalNeeded" : "groups.join.direct"), t("groups.join.until", { date: until })].join(" · ");
});

watch(
  [() => props.open, () => props.initialLink] as const,
  ([open, initial]) => {
    if (!open) return;
    link.value = initial;
    sent.value = "";
    error.value = "";
  },
  { immediate: true }
);

async function join(): Promise<void> {
  if (busy.value || !name.value.trim()) return;
  if (!isGroupLink(link.value)) {
    error.value = t("groups.join.notALink");
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    sent.value = await groups.join(link.value, name.value);
  } catch (err) {
    const code = errorCode(err);
    error.value = code === "notFound" ? t("groups.join.dead") : errorText(t, code);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Sheet :open="open" :title="t('groups.join.title')" @close="emit('close')">
    <p v-if="sent" class="settings-block__hint" role="status" data-group-join-sent>{{ t("groups.join.sent", { name: sent }) }}</p>
    <form v-else class="settings-block" novalidate @submit.prevent="join">
      <TextField v-model="link" :label="t('groups.join.link')" autocomplete="off" data-group-join-link />
      <List v-if="preview" :label="t('groups.join.preview')" data-group-join-preview>
        <ListItem :headline="preview.title" :supporting="previewLine" />
      </List>
      <TextField v-model="name" :label="t('groups.join.name')" :supporting="t('groups.join.nameHint')" autocomplete="nickname" data-group-join-name />
      <div v-if="busy" class="settings-block" role="status" data-group-join-pending>
        <p class="settings-block__hint">{{ t("groups.join.sending") }}</p>
        <Progress :label="t('groups.join.sending')" />
      </div>
      <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
      <div class="settings-block__pair">
        <Button variant="text" @click="emit('close')">{{ t("shell.cancel") }}</Button>
        <Button variant="filled" type="submit" :disabled="busy || !name.trim()" data-group-join-submit>{{ t("groups.join.submit") }}</Button>
      </div>
    </form>
  </Sheet>
</template>
