<script setup lang="ts">
/**
 * Toi: the profile, edited in place, then what concerns the account: a code to
 * share, another account, the password, leaving, deleting. Each opens a sheet.
 */
import { computed, onMounted, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import IconButton from "@/ui/m3/IconButton.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add, arrowBack, deleteSymbol, key, logout, qrCode, workspacePremium, type SymbolPaths } from "@/ui/icons/symbols";
import Sheet from "@/ui/m3/Sheet.vue";
import ProfileEditor from "@/features/profile/ProfileEditor.vue";
import { v1Scope } from "@/config/v1Scope";
import { avatars } from "@/qxp2/store/avatars";
import { chatTint } from "@/ui/chatTint";
import AccountSwitcher from "@/shell/AccountSwitcher.vue";
import ChangePassword from "./ChangePassword.vue";
import DeleteAccount from "./DeleteAccount.vue";

const props = defineProps<{ subject?: string | undefined }>();
const emit = defineEmits<{ back: []; invite: []; badges: []; askLogout: []; closed: [] }>();
const { t } = useI18n();
const asking = ref("");
const tint = computed(() => chatTint(avatars.state.own, "blue"));

interface Act { id: string; words: string; icon: SymbolPaths; data: Record<string, true> }
const acts = computed<Act[]>(() => [
  ...(v1Scope.accountBadges ? [{ id: "badges", words: t("prefs.section.badges"), icon: workspacePremium, data: { "data-open-badges": true as const } }] : []),
  { id: "code", words: t("prefs.x.shareCode"), icon: qrCode, data: { "data-settings-invite": true } },
  { id: "accounts", words: t("prefs.x.otherAccount"), icon: add, data: { "data-other-accounts": true } },
  { id: "password", words: t("prefs.x.password"), icon: key, data: { "data-settings-password": true } },
  { id: "logout", words: t("prefs.x.logout"), icon: logout, data: { "data-settings-logout": true } },
  { id: "delete", words: t("prefs.x.deleteAccount"), icon: deleteSymbol, data: { "data-settings-delete": true } },
]);
function act(id: string): void {
  if (id === "code") emit("invite");
  else if (id === "badges") emit("badges");
  else if (id === "logout") emit("askLogout");
  else asking.value = id;
}
// A search hit opens what it names.
onMounted(() => {
  if (props.subject) act(props.subject);
});
</script>

<template>
  <div class="me-page" data-sheet="chat" :style="tint" data-settings-page="profile">
    <IconButton class="me-page__back" :icon="arrowBack" :label="t('shell.back')" @click="emit('back')" />
    <div class="me-page__profile"><ProfileEditor /></div>
    <ul class="me-page__acts">
      <li v-for="a in acts" :key="a.id">
        <button type="button" class="me-page__act m3-interactive" v-bind="a.data" @click="act(a.id)"><span>{{ a.words }}</span><MaterialSymbol class="m3-icon" :icon="a.icon" /></button>
      </li>
    </ul>
  </div>
  <Sheet :open="asking === 'accounts'" :title="t('prefs.x.otherAccount')" @close="asking = ''"><AccountSwitcher @switched="emit('closed')" /></Sheet>
  <Sheet :open="asking === 'password'" :title="t('prefs.x.password')" @close="asking = ''"><ChangePassword /></Sheet>
  <Sheet :open="asking === 'delete'" role="alertdialog" :title="t('prefs.x.deleteAsk')" @close="asking = ''"><DeleteAccount @cancel="asking = ''" @deleted="emit('closed')" /></Sheet>
</template>

<style>
@layer components {
  .me-page {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    overflow: hidden auto;
    font-family: var(--font);
  }

  .me-page__back {
    position: absolute;
    z-index: var(--sheet-z);
    margin: calc(12 * var(--u)) calc(4 * var(--u));
    color: inherit;
  }

  .me-page__profile {
    flex: none;
    min-inline-size: 0;
    padding: 0 calc(20 * var(--u)) calc(20 * var(--u));
    background-color: var(--c-surface);
    --_edge: calc(20 * var(--u));
    /* Until a colour is chosen, the picture's. */
    --_accent: var(--_f);
  }

  /* The banner goes to the edges; without one, the colour itself. */
  .me-page .banner-settings {
    margin-inline: calc(-1 * var(--_edge));
  }

  .me-page .banner-settings .banner-settings__preview {
    border-radius: 0;
  }

  :where(.me-page) .banner-settings .banner-settings__preview[data-banner-preview="none"] {
    background-color: var(--_f);
    mask-image: none;
  }

  .me-page .pf__lead {
    --_sheet: var(--sheet-ink);
    --_sheet-ink: var(--_f);
  }

  /* Small and round in the photo's corners, clear of the face. */
  .me-page .profile-page__photo-tools .m3-icon-button {
    align-items: flex-end;
    justify-content: flex-start;
  }

  .me-page .profile-page__photo-tools [data-avatar-pick] {
    justify-content: flex-end;
  }

  .me-page .profile-page__photo-tools .m3-icon-button__container {
    flex: none;
    inline-size: calc(34 * var(--u));
    padding: 0;
    block-size: calc(34 * var(--u));
    border-radius: 50%;
    --_icon: calc(18 * var(--u));
  }

  :where(.me-page) [data-avatar-pick] .m3-icon-button__container {
    background-color: var(--sheet-ink);
    color: var(--_f);
  }

  .me-page__acts {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0 0 calc(24 * var(--u));
    list-style: none;
  }

  /* The pile goes on: each sheet a little darker, its round top over the one above. */
  .me-page__acts li {
    margin-block-start: calc(-20 * var(--u));
    padding-block-end: calc(20 * var(--u));
    border-radius: calc(20 * var(--u)) calc(20 * var(--u)) 0 0;
    background-color: color-mix(in srgb, var(--c-surface) calc(var(--_n, 0) * 8%), var(--_f));
  }

  .me-page__acts li:nth-child(2) { --_n: 1; }
  .me-page__acts li:nth-child(3) { --_n: 2; }
  .me-page__acts li:nth-child(4) { --_n: 3; }
  .me-page__acts li:nth-child(5) { --_n: 4; }
  .me-page__acts li:nth-child(6) { --_n: 5; }

  .me-page__act {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: calc(14 * var(--u));
    inline-size: 100%;
    min-block-size: calc(60 * var(--u));
    padding: calc(4 * var(--u)) calc(24 * var(--u));
    border: 0;
    background: none;
    color: inherit;
    font: 700 calc(18 * var(--t)) / 1.25 var(--font);
    text-align: start;
    cursor: pointer;
  }

  .me-page__act:focus-visible {
    outline: var(--focus-width) solid var(--_ink);
    outline-offset: -6px;
  }

  @media (width >= 840px) {
    .me-page {
      flex: 0 1 auto;
      flex-flow: row wrap;
      align-content: flex-start;
      align-items: flex-start;
      gap: calc(20 * var(--u));
      max-block-size: calc(100% - 70 * var(--u));
      margin-block-start: calc(70 * var(--u));
      padding: calc(20 * var(--u));
      border-radius: 0 calc(24 * var(--u)) calc(24 * var(--u));
      box-sizing: border-box;
    }

    .me-page__back {
      display: none;
    }

    /* Drawn as one surface of the colour: the white sheet only comes with a banner of one's own. */
    .me-page__profile:has([data-banner-preview="none"]) {
      background-color: transparent;
    }

    .me-page__profile {
      flex: 1 1 calc(420 * var(--u));
      overflow: hidden;
      border-radius: calc(20 * var(--u));
    }

    .me-page__acts {
      flex: 0 1 calc(216 * var(--u));
      gap: calc(14 * var(--u));
      padding: calc(40 * var(--u)) 0 0;
    }

    .me-page__acts li:nth-child(n) {
      margin: 0;
      padding: 0;
      border-radius: calc(28 * var(--u));
      background-color: var(--_strong);
    }

    .me-page__act {
      justify-content: center;
      min-block-size: calc(56 * var(--u));
      font-size: calc(16 * var(--t));
      text-align: center;
    }

    .me-page__act .m3-icon {
      display: none;
    }
  }
}
</style>
