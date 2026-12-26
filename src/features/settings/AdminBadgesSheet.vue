<script setup lang="ts">
/**
 * Account badges: the operator types a login, sees the
 * account's badges, revokes one or grants one from the catalogue. Each
 * change is a request signed with the operator key and a signed entry of
 * the audit log; nothing here lists accounts.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { shownAccount } from "@/qxp2/store/shown";
import type { AccountId } from "@/qxp2/protocol";
import { adminAccountBadges, adminGrant, adminRevoke } from "@/qxp2/store/admin";
import { badgeLabel } from "@/config/badges";
import { errorText } from "@/shell/errors";
import BadgeIcon from "@/ui/BadgeIcon.vue";
import Button from "@/ui/m3/Button.vue";
import Chip from "@/ui/m3/Chip.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import TextField from "@/ui/m3/TextField.vue";

const props = defineProps<{ open: boolean; catalogue: readonly string[] }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

const login = ref("");
/** The account looked up and its badges; null before a lookup. */
const account = ref<{ login: string; badges: string[] } | null>(null);
const pick = ref<string | null>(null);
const busy = ref(false);
const error = ref("");
const grantable = computed(() => props.catalogue.filter((b) => !account.value?.badges.includes(b)));

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    login.value = "";
    account.value = null;
    pick.value = null;
    error.value = "";
  }
);

async function act(action: () => Promise<void>): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    await action();
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

const lookUp = (): Promise<void> =>
  act(async () => {
    const name = login.value.trim();
    account.value = null;
    pick.value = null;
    account.value = { login: name, badges: await adminAccountBadges(name) };
  });

async function refresh(name: string, from: AccountId | null): Promise<void> {
  account.value = { login: name, badges: await adminAccountBadges(name, from) };
}

const grant = (): Promise<void> =>
  act(async () => {
    const target = account.value;
    if (!target || !pick.value) return;
    const from = shownAccount();
    await adminGrant(target.login, pick.value, from);
    pick.value = null;
    await refresh(target.login, from);
  });

const revoke = (badge: string): Promise<void> =>
  act(async () => {
    const target = account.value;
    if (!target) return;
    const from = shownAccount();
    await adminRevoke(target.login, badge, from);
    await refresh(target.login, from);
  });
</script>

<template>
  <Sheet :open="open" :title="t('admin.accountBadges.title')" @close="emit('close')">
    <div class="settings-block" data-admin-account-badges>
      <form class="settings-block" @submit.prevent="lookUp">
        <TextField v-model="login" name="adminLogin" :label="t('admin.accountBadges.login')" :supporting="t('admin.accountBadges.loginHint')" :counter="false" autocomplete="off" />
        <div class="settings-block__pair">
          <Button variant="tonal" type="submit" :disabled="busy || !login.trim()" data-admin-look-up>{{ t("admin.accountBadges.lookUp") }}</Button>
        </div>
      </form>

      <template v-if="account">
        <h3 class="settings-block__label">{{ t("admin.accountBadges.held", { login: account.login }) }}</h3>
        <p v-if="!account.badges.length" class="settings-block__hint" data-admin-held-none>{{ t("admin.accountBadges.none") }}</p>
        <List v-else segmented in-pane :label="t('admin.accountBadges.held', { login: account.login })">
          <ListItem v-for="b in account.badges" :key="b" :headline="badgeLabel(t, b)" :data-admin-held="b">
            <template #leading><BadgeIcon :badge="b" /></template>
            <template #trailing>
              <Button variant="text" size="xs" :disabled="busy" :data-admin-revoke="b" @click="revoke(b)">{{ t("admin.accountBadges.revoke") }}</Button>
            </template>
          </ListItem>
        </List>

        <h3 class="settings-block__label">{{ t("admin.accountBadges.grant") }}</h3>
        <p v-if="!grantable.length" class="settings-block__hint">{{ t("admin.accountBadges.allHeld") }}</p>
        <div v-else class="settings-block__pair" role="group" :aria-label="t('admin.accountBadges.grant')">
          <Chip v-for="b in grantable" :key="b" kind="filter" :selected="pick === b" :data-admin-pick="b" @update:selected="(on: boolean) => (pick = on ? b : null)">{{ badgeLabel(t, b) }}</Chip>
        </div>
        <div class="settings-block__pair">
          <Button variant="filled" :disabled="busy || !pick" data-admin-grant @click="grant">{{ t("admin.accountBadges.grantButton") }}</Button>
        </div>
      </template>
      <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
    </div>
  </Sheet>
</template>
