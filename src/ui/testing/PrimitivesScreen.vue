<script setup lang="ts">
/**
 * Every primitive laid out like a settings detail pane, for the screenshot
 * harness. Development only; the controls work on local state.
 */
import { ref } from "vue";
import { numberFormat } from "@/utils/intl";
import { add, arrowBack, call, campaign, edit, group, mic, moreVert, presentToAll, search, send, videocam } from "@/ui/icons/symbols";
import Button from "@/ui/m3/Button.vue";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import Chip from "@/ui/m3/Chip.vue";
import Fab from "@/ui/m3/Fab.vue";
import FabMenu from "@/ui/m3/FabMenu.vue";
import FloatingToolbar from "@/ui/m3/FloatingToolbar.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import LoadingIndicator from "@/ui/m3/LoadingIndicator.vue";
import Menu from "@/ui/m3/Menu.vue";
import MenuItem from "@/ui/m3/MenuItem.vue";
import NavigationBar from "@/ui/m3/NavigationBar.vue";
import NavigationRail from "@/ui/m3/NavigationRail.vue";
import Progress from "@/ui/m3/Progress.vue";
import SelectableCards from "@/ui/m3/SelectableCards.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Slider from "@/ui/m3/Slider.vue";
import SwatchRow from "@/ui/m3/SwatchRow.vue";
import Switch from "@/ui/m3/Switch.vue";
import TopAppBar from "@/ui/m3/TopAppBar.vue";
import type { ChoicesFixture, SettingsSection, PrimitivesText } from "./screenFixtures";

const props = defineProps<{ text: PrimitivesText; sections: readonly SettingsSection[]; choices: ChoicesFixture }>();
const a = props.choices;
const x = props.text;
const theme = ref(a.value.theme);
const layout = ref(a.value.layout);
const accent = ref(a.value.accent);
const size = ref(a.value.textSize);
const filter = ref("all");
const motion = ref(true);
const receipts = ref(false);
const nav = ref("chats");
const muteOpen = ref(true);
const mute = ref("1h");
const micOn = ref(true);
const camOn = ref(false);
const sheet = ref(false);
const MUTES = [["1h", x.mute1h], ["8h", x.mute8h], ["always", x.muteAlways]] as const;
const percent = (n: number) => numberFormat("en", { style: "percent" }).format(n / 100);
</script>

<template>
  <main class="mock-primitives">
    <div class="mock-primitives__pane">
      <TopAppBar :title="x.title" :level="1">
        <template #leading><IconButton :icon="arrowBack" :label="x.back" /></template>
        <template #trailing>
          <IconButton :icon="search" :label="x.more" />
          <IconButton :icon="moreVert" :label="x.more" />
        </template>
      </TopAppBar>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.buttons }}</h2>
        <div class="mock-primitives__row">
          <Button size="xs">{{ x.save }}</Button>
          <Button :icon="send">{{ x.send }}</Button>
          <Button size="m" :icon="send">{{ x.send }}</Button>
          <Button variant="tonal" :icon="edit">{{ x.edit }}</Button>
          <Button variant="outlined">{{ x.save }}</Button>
          <Button variant="text">{{ x.save }}</Button>
          <Button variant="danger">{{ x.delete }}</Button>
          <Button variant="danger-tonal">{{ x.leave }}</Button>
          <Button variant="tonal" shape="square">{{ x.edit }}</Button>
          <IconButton :icon="moreVert" :label="x.more" />
          <IconButton variant="tonal" :icon="edit" :label="x.edit" />
          <IconButton variant="filled" :icon="send" :label="x.send" />
        </div>
      </section>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.choice }}</h2>
        <ChoiceGroup v-model="theme" :options="a.pane.themes" :label="a.pane.themeLabel" />
      </section>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.cards }}</h2>
        <SelectableCards v-model="layout" :options="a.pane.layouts" :label="a.pane.layoutLabel">
          <template #option="{ option }">
            <span class="mock-primitives__preview">{{ option.value === 'bubbles' ? a.pane.sample.outgoing : a.pane.sample.incoming }}</span>
          </template>
        </SelectableCards>
      </section>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.chips }}</h2>
        <div class="mock-primitives__row">
          <Chip kind="filter" :selected="filter === 'all'" @update:selected="filter = 'all'">{{ x.all }}</Chip>
          <Chip kind="filter" :selected="filter === 'unread'" :count="3" @update:selected="filter = 'unread'">{{ x.unread }}</Chip>
          <Chip kind="filter" :selected="filter === 'groups'" @update:selected="filter = 'groups'">{{ x.groups }}</Chip>
        </div>
      </section>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.list }}</h2>
        <List segmented in-pane :label="x.list">
          <ListItem v-for="s in props.sections" :key="s.id" :headline="s.label" :icon="s.icon" :tone="s.tone" :trailing-text="s.trailing ?? ''" :selected="s.id === 'appearance'" interactive />
          <ListItem :headline="a.pane.motionTitle" :supporting="a.pane.motionDetail">
            <template #trailing><Switch v-model="motion"><span class="m3-visually-hidden">{{ a.pane.motionTitle }}</span></Switch></template>
          </ListItem>
          <ListItem :headline="x.receipts">
            <template #trailing><Switch v-model="receipts"><span class="m3-visually-hidden">{{ x.receipts }}</span></Switch></template>
          </ListItem>
          <ListItem :headline="a.pane.languageLabel" :trailing-text="a.pane.languageValue" chevron interactive />
        </List>
      </section>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.slider }}</h2>
        <Slider v-model="size" :stops="a.pane.textSizes" :label="a.pane.textSizeLabel" :value-text="percent" />
      </section>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.swatches }}</h2>
        <SwatchRow v-model="accent" :options="a.pane.accents" :label="a.pane.accentLabel" />
      </section>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.feedback }}</h2>
        <div class="mock-primitives__row">
          <LoadingIndicator :label="x.loading" />
          <LoadingIndicator :label="x.loading" contained />
          <Progress class="mock-primitives__grow" :label="x.uploading" :value="0.6" wavy />
        </div>
      </section>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.toolbar }}</h2>
        <div class="mock-primitives__row">
          <FloatingToolbar :label="x.call">
            <IconButton v-model:selected="micOn" toggle variant="tonal" size="m" :icon="mic" :label="x.mic" />
            <IconButton v-model:selected="camOn" toggle variant="tonal" size="m" :icon="videocam" :label="x.camera" />
            <IconButton variant="tonal" size="m" :icon="presentToAll" :label="x.share" />
            <Button variant="danger" size="m" :icon="call">{{ x.leave }}</Button>
          </FloatingToolbar>
        </div>
      </section>

      <section class="mock-primitives__block mock-primitives__block--menu">
        <h2 class="mock-primitives__label">{{ x.menu }}</h2>
        <div class="mock-primitives__anchor">
          <Button variant="outlined" aria-haspopup="menu" :aria-expanded="muteOpen" @click="muteOpen = !muteOpen">{{ x.mute }}</Button>
          <Menu v-model:open="muteOpen" :label="x.mute">
            <MenuItem v-for="[value, label] in MUTES" :key="value" radio :checked="mute === value" @select="mute = value">{{ label }}</MenuItem>
          </Menu>
        </div>
        <Button variant="tonal" @click="sheet = true">{{ x.sheet }}</Button>
      </section>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.fab }}</h2>
        <div class="mock-primitives__row mock-primitives__row--fab">
          <Fab :icon="edit" :label="x.newChat" />
          <Fab :icon="edit" :label="x.newChat" extended />
          <FabMenu :icon="add" :label="x.newChat" :close-label="x.close" :actions="[{ id: 'group', label: x.newGroup, icon: group }, { id: 'channel', label: x.newChannel, icon: campaign }]" />
        </div>
      </section>

      <section class="mock-primitives__block">
        <h2 class="mock-primitives__label">{{ x.navigation }}</h2>
        <div class="mock-primitives__row mock-primitives__row--top">
          <NavigationRail v-model="nav" class="mock-primitives__rail" :items="a.navItems" :label="a.navLabel" />
          <NavigationRail v-model="nav" class="mock-primitives__rail" :items="a.navItems" :label="a.navLabel" expanded />
        </div>
        <NavigationBar v-model="nav" :items="a.navItems.slice(0, 4)" :label="a.navLabel" />
      </section>
    </div>

    <Sheet :open="sheet" :title="x.sheetTitle" @close="sheet = false">
      <p>{{ x.sheetBody }}</p>
      <template #actions>
        <Button variant="text" @click="sheet = false">{{ x.cancel }}</Button>
        <Button variant="danger" @click="sheet = false">{{ x.delete }}</Button>
      </template>
    </Sheet>
  </main>
</template>

<style>
@layer components {
  .mock-primitives {
    block-size: 100vh;
    overflow: auto;
    padding: var(--s-12);
    background-color: var(--c-surface-container);
    color: var(--c-on-surface);
    font-family: var(--font);
  }

  .mock-primitives__pane {
    display: flex;
    flex-direction: column;
    gap: var(--s-24);
    max-inline-size: var(--gate-wide);
    margin: 0 auto;
    padding: 0 var(--s-24) var(--s-32);
    border-radius: var(--r-extra-large);
    background-color: var(--c-surface);
  }

  .mock-primitives__block {
    display: flex;
    flex-direction: column;
    gap: var(--s-12);
  }

  .mock-primitives__block--menu {
    align-items: flex-start;
    padding-block-end: calc(3 * var(--s-48));
  }

  .mock-primitives__label {
    margin: 0;
    font: var(--t-label-large);
    font-weight: var(--t-label-large-weight-emphasized);
  }

  .mock-primitives__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-8);
  }

  .mock-primitives__row--top {
    align-items: stretch;
  }

  .mock-primitives__row--fab {
    padding-block-start: var(--s-64);
    gap: var(--s-16);
  }

  .mock-primitives__rail {
    min-block-size: var(--sheet-max);
    border-radius: var(--r-extra-large);
    background-color: var(--c-surface-container);
  }

  .mock-primitives__anchor {
    position: relative;
  }

  .mock-primitives__grow {
    flex: 1 1 auto;
  }

  .mock-primitives__preview {
    font: var(--t-body-medium);
  }

  @media (width < 600px) {
    .mock-primitives {
      padding: 0;
      background-color: var(--c-surface);
    }

    .mock-primitives__pane {
      padding-inline: var(--s-16);
      border-radius: 0;
    }
  }
}
</style>
