<script setup lang="ts">
/**
 * The logged-in frame with fixture panes, for the screenshot harness:
 * navigation per window class, a list and the empty detail. Development only.
 */
import { ref } from "vue";
import AppFrame from "@/shell/AppFrame.vue";
import EmptyPane from "@/shell/EmptyPane.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import { forum } from "@/ui/icons/symbols";
import { MY_PICTURE, type ShellFixture } from "./screenFixtures";

const props = defineProps<{ fixture: ShellFixture }>();
const f = props.fixture;
const destination = ref("chats");
</script>

<template>
  <div class="mock-shell">
    <AppFrame v-model="destination" :items="f.items" :bar-items="f.barItems" :text="f.text" :me="MY_PICTURE" :list-label="f.title" :detail-label="f.detailLabel" :detail-open="false">
      <template #list>
        <h1 class="mock-shell__title">{{ f.title }}</h1>
        <List :label="f.title">
          <ListItem v-for="row in f.rows" :key="row.name" :headline="row.name" :supporting="row.preview" :icon="row.icon" interactive />
        </List>
      </template>
      <template #detail>
        <EmptyPane :icon="forum" :title="f.placeholder" />
      </template>
    </AppFrame>
  </div>
</template>

<style>
@layer components {
  .mock-shell {
    display: flex;
    flex-direction: column;
    block-size: 100vh;
  }

  .mock-shell__title {
    margin: 0;
    padding: var(--s-4) var(--s-16) var(--s-12);
    font: var(--t-headline-small);
  }
}
</style>
