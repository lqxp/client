<script setup lang="ts">
/** The other accounts of this browser, behind one quiet button; `way`: behind a waiting sheet of the pile; `lock`: behind one of the lock's ways. */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { session } from "@/qxp2/store/session";
import PileWay from "@/shell/arrival/PileWay.vue";
import AccountSwitcher from "@/shell/AccountSwitcher.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { person } from "@/ui/icons/symbols";
import Button from "@/ui/m3/Button.vue";
import Sheet from "@/ui/m3/Sheet.vue";

const props = defineProps<{ allowAdd: boolean; way?: boolean; lock?: boolean }>();
const { t } = useI18n();
const open = ref(false);
const vault = computed(() => session.state.snapshot.vault);
const any = computed(() => vault.value.accounts.some((a) => a.id !== vault.value.account) || (props.allowAdd && vault.value.account !== null));
</script>

<template>
  <template v-if="any && props.way">
    <PileWay ground="olive" class="pile__way--other" data-other-accounts @click="open = true">{{ t("shell.arrival.otherAccount") }}</PileWay>
    <Sheet :open="open" :title="t('shell.accounts.title')" @close="open = false"><AccountSwitcher :allow-add="props.allowAdd" @switched="open = false" /></Sheet>
  </template>
  <template v-else-if="any && props.lock">
    <button type="button" class="lock__way" data-other-accounts @click="open = true"><MaterialSymbol class="m3-icon" :icon="person" />{{ t("prefs.x.otherAccount") }}</button>
    <Sheet :open="open" :title="t('shell.accounts.title')" @close="open = false"><AccountSwitcher :allow-add="props.allowAdd" @switched="open = false" /></Sheet>
  </template>
  <div v-else-if="any" class="other-accounts">
    <Button variant="text" data-other-accounts @click="open = true">{{ t("shell.arrival.otherAccount") }}</Button>
    <Sheet :open="open" :title="t('shell.accounts.title')" @close="open = false">
      <AccountSwitcher :allow-add="props.allowAdd" @switched="open = false" />
    </Sheet>
  </div>
</template>

<style>
@layer components {
  .other-accounts {
    display: grid;
    justify-items: center;
  }

  @media (min-width: 840px) {
    .arrival:not(.arrival--welcome) .other-accounts {
      justify-items: start;
    }
  }
}
</style>
