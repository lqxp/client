<script setup lang="ts">
/**
 * The rules a form asks for, as a checklist that ticks while the user types. The submit button points
 * at it with aria-describedby while a rule breaks. Each row says its state in
 * text, so colour and glyph are not the only signal.
 */
import { useI18n } from "@/composables/useI18n";
import { ruleText, type Check } from "@/shell/formRules";

const props = defineProps<{ rules: readonly Check[]; id: string }>();
const { t } = useI18n();
</script>

<template>
  <div :id="props.id" role="list" :aria-label="t('shell.onboarding.rules.title')" data-rules>
    <p v-for="rule in props.rules" :key="rule.field + rule.key" class="gate__hint" role="listitem" :data-rule="rule.field" :data-met="rule.met">
      <span aria-hidden="true">{{ rule.met ? "✓" : "○" }}</span>
      {{ ruleText(t, rule) }}
      <span class="m3-visually-hidden">{{ rule.met ? t("shell.onboarding.rules.done") : t("shell.onboarding.rules.todo") }}</span>
    </p>
  </div>
</template>
