<script setup lang="ts">
/** Deletes the account, on the server first, then this device's copy. Starts with a fresh login with the current password inside the core. */
import { ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Switch from "@/ui/m3/Switch.vue";
import TextField from "@/ui/m3/TextField.vue";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";

const emit = defineEmits<{ deleted: [] }>();
const { t } = useI18n();
const deleting = ref(false);
const confirmDelete = ref(false);
const deletePassword = ref("");
const deleteError = ref("");

async function remove(): Promise<void> {
  if (!confirmDelete.value || !deletePassword.value || deleting.value) return;
  deleting.value = true;
  deleteError.value = "";
  try {
    await session.deleteAccount(deletePassword.value);
    deletePassword.value = "";
    confirmDelete.value = false;
    emit("deleted");
  } catch (err) {
    deleteError.value = errorText(t, errorCode(err));
  } finally {
    deleting.value = false;
  }
}
</script>

<template>
  <form class="settings-block" novalidate data-delete-account @submit.prevent="remove">
    <p>{{ t("prefs.x.deleteBody") }}</p>
    <p>{{ t("prefs.x.forever") }}</p>
    <TextField v-model="deletePassword" :label="t('prefs.x.yourPassword')" name="deletePassword" type="password" autocomplete="current-password" :maxlength="1024" :counter="false" required />
    <List segmented in-pane :label="t('shell.deleteAccount.title')">
      <ListItem :headline="t('shell.deleteAccount.confirm')">
        <template #trailing><Switch v-model="confirmDelete" name="confirmDelete"><span class="m3-visually-hidden">{{ t("shell.deleteAccount.confirm") }}</span></Switch></template>
      </ListItem>
    </List>
    <p v-if="deleting" class="settings-block__hint" role="status">{{ t("shell.onboarding.checking") }}</p>
    <Button type="submit" class="settings-block__start" variant="danger" :disabled="deleting || !confirmDelete || !deletePassword">{{ t("shell.deleteAccount.submit") }}</Button>
    <p v-if="deleteError" class="settings-block__error" role="alert">{{ deleteError }}</p>
  </form>
</template>
