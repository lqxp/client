<script setup lang="ts">
/** Changes the account's password: the other devices are logged out, this one keeps a new session. Starts with a fresh login with the current password inside the core. */
import { computed, reactive, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import RuleList from "@/shell/RuleList.vue";
import { MIN_PASSWORD, checks, problemText, type Field } from "@/shell/formRules";
import Button from "@/ui/m3/Button.vue";
import TextField from "@/ui/m3/TextField.vue";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";

const { t } = useI18n();

const current = ref("");
const next = ref("");
const again = ref("");
const changing = ref(false);
const changeError = ref("");
const changed = ref(false);

/** Fields the user has left: only those show why they are refused (the checklist always shows every rule). */
const touched = reactive(new Set<Field>());
const rules = computed(() => checks({ current: current.value, password: next.value, confirm: again.value, newPassword: true }));
const canChange = computed(() => rules.value.every((rule) => rule.met));
const errors = computed(() => {
  const out: Partial<Record<Field, string>> = {};
  for (const rule of rules.value) if (!rule.met && touched.has(rule.field)) out[rule.field] = problemText(t, rule);
  return out;
});
const FIELDS: Record<string, Field> = { currentPassword: "current", newPassword: "password", newPasswordAgain: "confirm" };
function onBlur(event: FocusEvent): void {
  const field = event.target instanceof HTMLElement ? FIELDS[event.target.getAttribute("name") ?? ""] : undefined;
  if (field) touched.add(field);
}

async function change(): Promise<void> {
  if (changing.value || !canChange.value) return;
  changing.value = true;
  changeError.value = "";
  changed.value = false;
  try {
    await session.changePassword(current.value, next.value);
    current.value = "";
    next.value = "";
    again.value = "";
    changed.value = true;
    touched.clear();
  } catch (err) {
    changeError.value = errorText(t, errorCode(err));
  } finally {
    changing.value = false;
  }
}
</script>

<template>
  <form class="settings-block" novalidate data-change-password @focusout="onBlur" @submit.prevent="change">
    <p class="settings-block__hint">{{ t("shell.password.hint") }}</p>
    <TextField v-model="current" :label="t('shell.password.current')" name="currentPassword" type="password" autocomplete="current-password" :maxlength="1024" :counter="false" required :error="errors.current ?? ''" />
    <TextField
      v-model="next"
      :label="t('shell.password.new')"
      name="newPassword"
      type="password"
      autocomplete="new-password"
      :minlength="MIN_PASSWORD"
      :maxlength="1024"
      :counter="false"
      required
      :supporting="t('shell.onboarding.passwordRule', { count: String(MIN_PASSWORD) })"
      :error="errors.password ?? ''"
    />
    <TextField v-model="again" :label="t('shell.onboarding.confirm')" name="newPasswordAgain" type="password" autocomplete="new-password" :maxlength="1024" :counter="false" required :error="errors.confirm ?? ''" />
    <p v-if="changing" class="settings-block__hint" role="status">{{ t("shell.onboarding.checking") }}</p>
    <RuleList id="change-password-rules" :rules="rules" />
    <Button type="submit" class="settings-block__start" :disabled="changing || !canChange" :aria-describedby="canChange ? undefined : 'change-password-rules'">{{ t("shell.password.submit") }}</Button>
    <p v-if="changed" role="status" data-password-changed>{{ t("shell.password.done") }}</p>
    <p v-if="changeError" class="settings-block__error" role="alert">{{ changeError }}</p>
  </form>
</template>
