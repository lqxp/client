<script setup lang="ts">
/**
 * `/screens/:name` (development builds only): one screen with its fixture
 * data, for scripts/shoot-screens.mjs and design review.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";
import { SCREENS, isScreenName } from "./screenFixtures";
import { v1Scope } from "@/config/v1Scope";

// The fixtures also draw what v1 hides, so the browser tests keep covering it.
v1Scope.accountBadges = true;

const route = useRoute();
const name = computed(() => String(route.params["name"] ?? ""));
const screen = computed(() => (isScreenName(name.value) ? SCREENS[name.value] : null));
</script>

<template>
  <div v-if="screen" class="screens" data-screen><component :is="screen" /></div>
  <p v-else data-screen-missing>{{ name }}: {{ Object.keys(SCREENS).join(", ") }}</p>
</template>

<style>
@layer components {
  .screens {
    display: contents;
  }

  /* The mocks that draw the app frame fill the window. */
  .mock-chats {
    display: flex;
    flex-direction: column;
    block-size: calc(100vh - var(--call-top, 0px));
  }
}
</style>
