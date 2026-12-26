<script setup lang="ts">
/**
 * The accounts of this browser: each has its own encrypted vault and
 * only one is open at a time.
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { calls } from "@/features/calls/callStore";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import type { AccountId } from "@/qxp2/protocol";
import NoticeCard from "@/shell/NoticeCard.vue";
import Button from "@/ui/m3/Button.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import { lock, personAdd } from "@/ui/icons/symbols";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";

const props = withDefaults(defineProps<{ allowAdd?: boolean }>(), { allowAdd: true });
const emit = defineEmits<{ switched: [] }>();
const { t } = useI18n();
const state = session.state;
const busy = ref(false);
const error = ref("");
/** What was asked for during a call, until the person agrees to end the call. */
const asking = ref<(() => Promise<unknown>) | null>(null);

const others = computed(() => state.snapshot.vault.accounts.filter((a) => a.id !== state.snapshot.vault.account));

/** One account is open at a time, and a call needs its account: during one, the person says first that it ends. */
function ask(task: () => Promise<unknown>): void {
  if (calls.running.value) asking.value = task;
  else void act(task);
}

async function act(task: () => Promise<unknown>): Promise<void> {
  asking.value = null;
  busy.value = true;
  error.value = "";
  try {
    await task();
    emit("switched");
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

const switchTo = (id: AccountId) => ask(() => session.accounts.switchTo(id));
const add = () => ask(() => session.accounts.add());
</script>

<template>
  <div v-if="others.length || (props.allowAdd && state.snapshot.vault.account !== null)" class="account-switcher">
    <List v-if="others.length" segmented :label="t('shell.accounts.others')">
      <ListItem
        v-for="(a, index) in others"
        :key="a.id"
        interactive
        :disabled="busy"
        :headline="a.label ?? t('shell.accounts.lockedName', { n: String(index + 1) })"
        :supporting="a.protected ? t('shell.accounts.protected') : ''"
        :data-account="a.label ?? ''"
        @click="switchTo(a.id)"
      >
        <template v-if="a.protected" #leading><MaterialSymbol class="m3-icon" :icon="lock" /></template>
      </ListItem>
    </List>
    <div v-if="props.allowAdd && state.snapshot.vault.account !== null">
      <Button variant="outlined" :icon="personAdd" :disabled="busy" @click="add">{{ t("shell.accounts.add") }}</Button>
    </div>
    <p class="account-switcher__hint">{{ t("shell.accounts.isolated") }}</p>
    <NoticeCard v-if="asking" role="alert" data-switch-in-call>
      <p>{{ t("shell.accounts.inCall") }}</p>
      <template #actions>
        <Button variant="text" data-switch-stay @click="asking = null">{{ t("shell.accounts.inCallNo") }}</Button>
        <Button variant="text" data-switch-yes @click="act(asking)">{{ t("shell.accounts.inCallYes") }}</Button>
      </template>
    </NoticeCard>
    <NoticeCard v-if="error" tone="alarm" role="alert"><p>{{ error }}</p></NoticeCard>
  </div>
</template>

<style>
@layer components {
  .account-switcher {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
  }

  .account-switcher__hint {
    margin: 0;
    color: var(--c-on-surface-variant);
    font-size: var(--t-body-small-size);
    line-height: var(--t-body-small-line-height);
  }
}
</style>
