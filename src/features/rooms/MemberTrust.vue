<script setup lang="ts">
/**
 * One member's badges in this group and the verification with them: the
 * 8 words (or the 60 digits) both read aloud, then "They match" marks the
 * member verified on this device. A member is a key of this group only:
 * verifying a contact does not verify them here, and there is no
 * code to scan.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { groups } from "@/qxp2/store/groups";
import type { ConversationId, GroupMemberView } from "@/qxp2/protocol";
import VerifyPane from "@/features/verify/VerifyPane.vue";
import type { VerifyResult } from "@/features/verify/types";
import BadgeMark from "@/ui/BadgeMark.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { chevronRight, verifiedUser } from "@/ui/icons/symbols";
import { v1Scope } from "@/config/v1Scope";

const props = defineProps<{ group: ConversationId; member: GroupMemberView }>();
const { t } = useI18n();

const name = computed(() => props.member.displayName || t("groups.someone"));
const badges = computed(() => (v1Scope.accountBadges ? groups.badgesOf(props.group, props.member.member) : []));
/** From the group's latest detail: the sheet's member is the one picked, not reloaded. */
const verified = computed(() => groups.state.detail[props.group]?.members.find((m) => m.member === props.member.member)?.verified ?? props.member.verified);
const open = ref(false);
const digits = ref("");
const words = ref<readonly string[] | null>(null);
const result = ref<VerifyResult | null>(null);
const error = ref("");

watch(
  () => props.member.member,
  () => {
    open.value = false;
    result.value = null;
    error.value = "";
  }
);

async function show(): Promise<void> {
  open.value = !open.value;
  if (!open.value || words.value) return;
  try {
    const safety = await groups.memberSafety(props.group, props.member.member);
    digits.value = safety.digits;
    words.value = safety.words;
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  }
}

async function setVerified(on: boolean, said: VerifyResult | null = null): Promise<void> {
  result.value = said;
  error.value = "";
  try {
    await groups.setVerified(props.group, props.member.member, on);
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  }
}
</script>

<template>
  <div class="settings-block" data-member-trust>
    <p v-if="badges.length" class="member-trust__badges" data-member-badges>
      <span class="settings-block__label">{{ t("groupTrust.badges") }}</span>
      <BadgeMark v-for="badge in badges" :key="badge" :badge="badge" />
    </p>
    <button type="button" class="huge-row m3-interactive" :aria-expanded="open" data-member-verify @click="show">
      <MaterialSymbol class="m3-icon" :icon="verifiedUser" :filled="verified" /><span class="huge-row__label">{{ t("groupTrust.verify") }}</span><span v-if="verified" class="huge-row__value">{{ t("groupTrust.verified") }}</span><MaterialSymbol class="m3-icon" :icon="chevronRight" />
    </button>
    <VerifyPane
      v-if="open"
      :name="name"
      :verified="verified"
      code=""
      :digits="digits"
      :words="words"
      :result="result"
      :scanning="false"
      :error="error"
      :explain="t('groupTrust.explain', { name })"
      :denied="t('groupTrust.denied')"
      @confirm="setVerified(true)"
      @deny="setVerified(false, 'saidNo')"
      @unverify="setVerified(false)"
    />
  </div>
</template>

<style>
@layer components {
  .member-trust__badges {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-8);
    margin: 0;
  }
}
</style>
