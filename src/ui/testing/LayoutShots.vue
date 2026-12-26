<script setup lang="ts">
/**
 * The logged-in app itself (ChatLayout, its stores and pages) on a worker
 * that answers from a table: for the pages reached inside it (calls, people,
 * a group's page, search, the emoji panel). Development only.
 */
import { nextTick, onMounted, toRaw } from "vue";
import ChatLayout from "@/shell/ChatLayout.vue";
import { withCoreKeyChanges } from "@/qxp2/store/keyChanges";
import { session } from "@/qxp2/store/session";
import { useFakeWorker } from "./fakeWorker";
import { layoutAnswers, layoutSnapshot, type LayoutShot } from "./layoutFixtures";

const props = defineProps<{ shot: LayoutShot }>();

useFakeWorker(layoutAnswers(props.shot));
Reflect.set(toRaw(session.state), "snapshot", layoutSnapshot(props.shot));
Reflect.set(toRaw(session.state), "keyChanges", withCoreKeyChanges([], session.state.snapshot.contacts));
Reflect.set(toRaw(session.state), "feed", "connected");

onMounted(async () => {
  await nextTick();
  for (const selector of props.shot.open ?? []) {
    for (let i = 0; i < 100 && !document.querySelector(selector); i++) await new Promise((done) => setTimeout(done, 20));
    document.querySelector<HTMLElement>(selector)?.click();
  }
  document.documentElement.dataset["layout"] = "ready";
});
</script>

<template>
  <div class="layout-shot"><ChatLayout /></div>
</template>

<style>
@layer components {
  .layout-shot {
    display: flex;
    flex-direction: column;
    block-size: 100vh;
  }
}
</style>
