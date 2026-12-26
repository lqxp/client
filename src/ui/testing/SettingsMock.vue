<script setup lang="ts">
/**
 * The settings destination with fixture data, for the screenshot harness:
 * the frame, the settings list and one page. Development only.
 * A default slot replaces the page.
 */
import { ref } from "vue";
import AppFrame from "@/shell/AppFrame.vue";
import SettingsHome from "@/features/settings/SettingsHome.vue";
import AdminPage from "@/features/settings/AdminPage.vue";
import BadgesPage from "@/features/settings/BadgesPage.vue";
import { ADMIN_FIXTURE } from "@/qxp2/admin.fixture";
import SettingsPane from "@/features/settings/SettingsPane.vue";
import SettingsPages from "@/shell/SettingsPages.vue";
import type { Profile } from "@/qxp2/protocol";
import { refuse, settingsAnswers, useFakeWorker } from "./fakeWorker";
import { MY_PICTURE, type SettingsFixture } from "./screenFixtures";

const props = withDefaults(defineProps<{ fixture: SettingsFixture; detailOpen?: boolean }>(), { detailOpen: false });
const f = props.fixture;
const destination = ref("settings");

/** Our own profile, answered as the core would; the test reads back what the page sent. */
if (f.page === "profile") {
  const own: Profile = { displayName: "Mia Kerveillant", pronouns: "she/her", bio: "Sails on Sundays.", blocks: [{ kind: "links", links: [{ url: "https://mia.example" }] }], status: { kind: "online", text: "At the harbour" } };
  useFakeWorker({
    "profile.get": own,
    "profile.banner": null,
    "profile.set": ({ profile }: { profile: Profile }) => {
      if (profile.blocks?.some((b) => b.kind === "links" && b.links.some((link) => !link.url.startsWith("https://")))) return refuse("invalid");
      Reflect.set(window, "sentProfile", profile);
      return profile;
    },
    "profile.setBanner": ({ image }: { image: Uint8Array | null }) => {
      Reflect.set(window, "sentBanner", image);
      return image;
    },
    "profile.setAvatar": ({ image }: { image: Uint8Array | null }) => {
      Reflect.set(window, "sentAvatar", image);
      return image;
    },
  });
} else if (f.page !== "privacy") useFakeWorker(settingsAnswers());
</script>

<template>
  <div class="mock-chats">
    <AppFrame v-model="destination" :items="f.frame.items" :bar-items="f.frame.barItems" :text="f.frame.text" :me="MY_PICTURE" :list-label="f.frame.title" :detail-label="f.frame.title" :detail-open="props.detailOpen">
      <template #list>
        <SettingsHome :view="f.home" :active="f.page" />
      </template>
      <template #detail>
        <SettingsPages v-if="!$slots.default && f.page !== 'badges' && f.page !== 'admin'" :page="f.page" :subject="f.subject" :logout-asked="false" />
        <SettingsPane v-else>
          <slot v-if="$slots.default" />
          <BadgesPage v-else-if="f.page === 'badges'" :badges="f.badges" />
          <AdminPage v-else :view="ADMIN_FIXTURE" :tab="f.adminTab ?? 'overview'" />
        </SettingsPane>
      </template>
    </AppFrame>
  </div>
</template>
