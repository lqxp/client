<script setup lang="ts">
/** À propos: the version and whether it is signed, the licences, and what a developer checks. */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { safetyGroups } from "@/ui/qr";
import HugeBubbles from "@/features/settings/HugeBubbles.vue";
import type { Subject } from "@/features/settings/types";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { code, description, verifiedUser, warning } from "@/ui/icons/symbols";
import Switch from "@/ui/m3/Switch.vue";
import { session } from "@/qxp2/store/session";
import { developerMode } from "@/shell/developerMode";
import KtDiagnostics from "@/shell/KtDiagnostics.vue";
import { release, RUNNING_VERSION } from "@/shell/releaseState";

const open = defineModel<string>("open", { required: true });
defineEmits<{ back: [] }>();
const { t } = useI18n();
const x = (key: string) => t(`prefs.x.${key}`);
const state = session.state;
const signed = computed(() => release.value?.kind === "ok" || release.value?.kind === "unlogged");
const manifest = computed(() => (release.value?.kind === "ok" || release.value?.kind === "unlogged" ? release.value.info.manifestSha256 : null));
const host = ref(location.host);
const subjects = computed<Subject[]>(() => [
  { id: "version", label: x(signed.value ? "signed" : "unsigned"), sheet: "blue", edge: "top", icon: signed.value ? verifiedUser : warning },
  { id: "licences", label: x("licences"), sheet: "slate", edge: "bottom", icon: description },
  { id: "dev", label: x("dev"), sheet: "olive", edge: "bottom", icon: code },
]);
</script>

<template>
  <HugeBubbles v-model:open="open" page="about" sheet="blue" :fill="open === 'version'" :title="t('prefs.section.about')" :subjects="subjects" @back="$emit('back')">
    <template #version>
      <div class="about">
        <img class="about__logo" src="/favicon.svg" alt="" />
        <p class="about__name">QxChat {{ RUNNING_VERSION }}</p>
        <p class="about__line"><MaterialSymbol class="m3-icon" :icon="signed ? verifiedUser : warning" />{{ x(signed ? "signed" : "unsigned") }}</p>
        <p class="about__line">{{ x("brittany") }}</p>
      </div>
    </template>
    <template #licences>
      <h3>{{ x("licences") }}</h3>
      <h4>{{ t("shell.release.emoji") }}</h4>
      <p data-emoji-credit>{{ t("shell.release.emojiCredit") }}</p>
      <p><a href="licenses/noto-emoji-animation.txt" target="_blank" rel="noopener">{{ t("shell.release.licence") }}</a> · <a href="licenses/noto-color-emoji-OFL.txt" target="_blank" rel="noopener">OFL</a></p>
    </template>
    <template #dev>
      <Switch v-model="developerMode" data-row="AB10">{{ x("dev") }}</Switch>
      <KtDiagnostics />
      <dl data-release-facts>
        <dt>{{ x("server") }}</dt>
        <dd>{{ host }}</dd>
        <template v-if="manifest">
          <dt>{{ x("print") }}</dt>
          <dd><code>{{ manifest }}</code></dd>
        </template>
        <template v-if="state.snapshot.configSeq !== null">
          <dt>{{ t("shell.config.seq") }}</dt>
          <dd data-config-seq>{{ state.snapshot.configSeq }}</dd>
        </template>
        <dt>{{ t("qxp2.auth.login") }}</dt>
        <dd data-settings-login>{{ state.snapshot.login }}</dd>
        <dt>{{ t("shell.settings.householdKey") }}</dt>
        <dd><code data-household-key>{{ safetyGroups(state.snapshot.fingerprint ?? "").join(" ") }}</code></dd>
      </dl>
    </template>
  </HugeBubbles>
</template>

<style>
@layer components {
  .about {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: calc(10 * var(--u));
    min-block-size: calc(480 * var(--u));
    text-align: center;
  }

  .is-wide .about {
    min-block-size: 100%;
  }

  .about__logo {
    inline-size: calc(164 * var(--u));
    block-size: calc(164 * var(--u));
    margin-block-end: calc(18 * var(--u));
  }

  .huge .about__name {
    font-size: calc(32 * var(--t));
    font-weight: var(--sheet-bold);
  }

  .about__line {
    display: flex;
    align-items: center;
    gap: calc(8 * var(--u));
  }
}
</style>
