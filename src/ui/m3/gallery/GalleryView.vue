<script setup lang="ts">
/**
 * Every Material 3 primitive in each variant, size and state, for design
 * review and the gallery's accessibility tests. Development builds only: the
 * router adds the route under import.meta.env.DEV, so a release has neither
 * the route nor this file. Theme and language switch here; reduced motion
 * follows the system setting.
 */
import { computed, ref } from "vue";
import { numberFormat } from "@/utils/intl";
import { LOCALE_LABELS, useI18n } from "@/composables/useI18n";
import { appearance, setAppearance } from "@/shell/theme";
import type { ThemeMode } from "@/shell/theme";
import { add, arrowBack, call, chat, edit, menu, moreVert, person, search, send, settings, share, star, videocam, visibility } from "@/ui/icons/symbols";
import Badge from "../Badge.vue";
import Button from "../Button.vue";
import ButtonGroup from "../ButtonGroup.vue";
import Card from "../Card.vue";
import Checkbox from "../Checkbox.vue";
import Chip from "../Chip.vue";
import Fab from "../Fab.vue";
import IconButton from "../IconButton.vue";
import List from "../List.vue";
import ListItem from "../ListItem.vue";
import LoadingIndicator from "../LoadingIndicator.vue";
import Menu from "../Menu.vue";
import MenuItem from "../MenuItem.vue";
import NavigationBar from "../NavigationBar.vue";
import NavigationRail from "../NavigationRail.vue";
import Progress from "../Progress.vue";
import Snackbar from "../Snackbar.vue";
import SplitButton from "../SplitButton.vue";
import Surface from "../Surface.vue";
import Switch from "../Switch.vue";
import TextField from "../TextField.vue";
import Sheet from "../Sheet.vue";
import ChoiceGroup from "../ChoiceGroup.vue";
import FabMenu from "../FabMenu.vue";
import FloatingToolbar from "../FloatingToolbar.vue";
import MenuSelect from "../MenuSelect.vue";
import SelectableCards from "../SelectableCards.vue";
import Slider from "../Slider.vue";
import RadioGroup from "../RadioGroup.vue";
import SwatchRow from "../SwatchRow.vue";
import { ACCENT_SEEDS } from "@/design/accents.generated";
import { TEXT_SIZES } from "@/shell/theme";
import Tooltip from "../Tooltip.vue";
import TopAppBar from "../TopAppBar.vue";
import { GALLERY_TEXT } from "./galleryText";
import type { GalleryKey } from "./galleryText";
import type { ButtonVariant, IconButtonVariant, NavItem, Size } from "../types";

const { t, locale, availableLocales } = useI18n();
const g = (key: GalleryKey): string => (locale.value in GALLERY_TEXT ? GALLERY_TEXT[locale.value as keyof typeof GALLERY_TEXT] : GALLERY_TEXT.en)[key];
const RANGES = ["day", "week", "month"] as const;

const THEMES: readonly ThemeMode[] = ["system", "light", "dark"];
const SIZES: readonly Size[] = ["xs", "s", "m", "l", "xl"];
const VARIANTS: readonly ButtonVariant[] = ["filled", "tonal", "outlined", "text", "elevated", "danger", "danger-tonal"];
const ICON_VARIANTS: readonly IconButtonVariant[] = ["standard", "filled", "tonal", "outlined"];

const toggles = ref<Record<string, boolean>>({});
const toggled = (key: string) => toggles.value[key] ?? false;
const setToggle = (key: string, on: boolean) => (toggles.value = { ...toggles.value, [key]: on });

const range = ref("week");
const filters = ref({ unread: true, favourite: false });
const chips = ref(["Alice", "Bob"]);
const splitOpen = ref(false);
const menuOpen = ref(false);
const menuChecked = ref(true);
const snackbar = ref(false);
const name = ref("");
const named = ref("Alice");
const password = ref("short");
const notify = ref(true);
const receipts = ref(false);
const icons = ref(true);
const agree = ref(true);
const mode = ref("standard");
const radio = ref("a");
const layout = ref<"bubbles" | "lines">("bubbles");
const textSize = ref(100);
const accent = ref("blue");
const mic = ref(true);
const accents = computed(() => Object.entries(ACCENT_SEEDS).map(([value, color], i) => ({ value, color, label: `${g('accent')} ${i + 1}` })));
const percent = (n: number) => numberFormat(locale.value, { style: "percent" }).format(n / 100);
const progress = ref(0.4);
const destination = ref("chats");
const sheet = ref<"none" | "content" | "half">("none");

const navItems = computed<NavItem[]>(() => [
  { id: "chats", label: g('chats'), icon: chat, badge: 3 },
  { id: "calls", label: g('calls'), icon: call, badge: "dot" },
  { id: "contacts", label: g('contacts'), icon: person },
  { id: "settings", label: g('settings'), icon: settings },
]);

const step = (delta: number) => numberFormat(locale.value, { style: "percent", signDisplay: "always" }).format(delta);

</script>

<template>
  <main class="m3-gallery">
    <TopAppBar :title="g('title')" variant="small">
      <template #trailing>
        <ButtonGroup kind="connected" size="xs" :label="g('theme')">
          <Button v-for="choice in THEMES" :key="choice" size="xs" variant="tonal" toggle :selected="appearance.theme === choice" @update:selected="setAppearance({ theme: choice })">
            {{ t(`shell.settings.theme.${choice}`) }}
          </Button>
        </ButtonGroup>
      </template>
    </TopAppBar>

    <div class="m3-gallery__bar">
      <ButtonGroup kind="connected" size="xs" :label="g('language')">
        <Button v-for="code in availableLocales" :key="code" size="xs" variant="tonal" toggle :selected="locale === code" :lang="code" @update:selected="locale = code">
          {{ LOCALE_LABELS[code] }}
        </Button>
      </ButtonGroup>
      <p class="m3-gallery__note">{{ g('motionNote') }}</p>
    </div>

    <section class="m3-gallery__section" aria-labelledby="g-buttons">
      <h2 id="g-buttons">{{ g('buttons') }}</h2>
      <div v-for="variant in VARIANTS" :key="variant" class="m3-gallery__row">
        <Button v-for="size in SIZES" :key="size" :variant="variant" :size="size">{{ g('save') }}</Button>
        <Button :variant="variant" :icon="send">{{ g('send') }}</Button>
        <Button :variant="variant" shape="square" :icon="edit">{{ g('edit') }}</Button>
        <Button :variant="variant" toggle :selected="toggled(`b-${variant}`)" @update:selected="setToggle(`b-${variant}`, $event)">{{ g('favourite') }}</Button>
        <Button :variant="variant" disabled>{{ g('disabled') }}</Button>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-icon-buttons">
      <h2 id="g-icon-buttons">{{ g('iconButtons') }}</h2>
      <div v-for="variant in ICON_VARIANTS" :key="variant" class="m3-gallery__row">
        <IconButton v-for="size in SIZES" :key="size" :variant="variant" :size="size" :icon="star" :label="g('favourite')" />
        <IconButton :variant="variant" width="narrow" :icon="moreVert" :label="g('more')" />
        <IconButton :variant="variant" width="wide" shape="square" :icon="search" :label="g('search')" />
        <IconButton :variant="variant" toggle :selected="toggled(`i-${variant}`)" :icon="star" :label="g('favourite')" @update:selected="setToggle(`i-${variant}`, $event)" />
        <IconButton :variant="variant" disabled :icon="edit" :label="g('disabled')" />
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-groups">
      <h2 id="g-groups">{{ g('groups') }}</h2>
      <div class="m3-gallery__row">
        <ButtonGroup kind="standard" size="m" :label="g('options')">
          <IconButton size="m" variant="tonal" :icon="call" :label="g('call')" />
          <IconButton size="m" variant="filled" width="wide" :icon="videocam" :label="g('video')" />
          <IconButton size="m" variant="tonal" :icon="share" :label="g('share')" />
        </ButtonGroup>
        <ButtonGroup kind="connected" size="s" :label="g('options')">
          <Button v-for="r in RANGES" :key="r" variant="tonal" toggle :selected="range === r" @update:selected="range = r">{{ g(r) }}</Button>
        </ButtonGroup>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-split">
      <h2 id="g-split">{{ g('split') }}</h2>
      <div class="m3-gallery__row">
        <SplitButton v-model:open="splitOpen" :icon="send" :menu-label="g('more')">
          {{ g('send') }}
          <template #menu>
            <Menu v-model:open="splitOpen" :label="g('more')">
              <MenuItem :icon="edit">{{ g('edit') }}</MenuItem>
              <MenuItem :icon="share">{{ g('share') }}</MenuItem>
            </Menu>
          </template>
        </SplitButton>
        <SplitButton variant="tonal" size="m" :menu-label="g('more')">{{ g('save') }}</SplitButton>
        <SplitButton variant="outlined" :menu-label="g('more')">{{ g('share') }}</SplitButton>
        <SplitButton variant="elevated" disabled :menu-label="g('more')">{{ g('disabled') }}</SplitButton>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-fab">
      <h2 id="g-fab">{{ g('fab') }}</h2>
      <div class="m3-gallery__row">
        <Fab :icon="add" :label="g('newChat')" />
        <Fab size="m" color="secondary-container" :icon="edit" :label="g('edit')" />
        <Fab size="l" color="tertiary-container" :icon="call" :label="g('call')" />
        <Fab color="primary" :icon="add" :label="g('newChat')" extended />
        <Fab size="m" color="secondary" :icon="edit" :label="g('edit')" extended />
        <Fab size="l" color="tertiary" :icon="call" :label="g('call')" extended />
        <FabMenu :icon="add" :label="g('newChat')" :close-label="g('cancel')" :actions="[{ id: 'edit', label: g('edit'), icon: edit }, { id: 'call', label: g('call'), icon: call }]" />
      </div>
      <FloatingToolbar :label="g('toolbar')">
        <IconButton v-model:selected="mic" toggle variant="tonal" size="m" :icon="call" :label="g('mic')" />
        <IconButton variant="tonal" size="m" :icon="videocam" :label="g('video')" />
        <Button variant="danger" size="m">{{ g('remove') }}</Button>
      </FloatingToolbar>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-chips">
      <h2 id="g-chips">{{ g('chips') }}</h2>
      <div class="m3-gallery__row">
        <Chip kind="assist" :icon="call">{{ g('verify') }}</Chip>
        <Chip kind="assist" elevated :icon="share">{{ g('share') }}</Chip>
        <Chip kind="filter" :selected="filters.unread" @update:selected="filters.unread = $event">{{ g('unread') }}</Chip>
        <Chip kind="filter" :selected="filters.favourite" @update:selected="filters.favourite = $event">{{ g('favourite') }}</Chip>
        <Chip v-for="contact in chips" :key="contact" kind="input" :icon="person" :remove-label="`${g('remove')} ${contact}`" @remove="chips = chips.filter((c) => c !== contact)">{{ contact }}</Chip>
        <Chip kind="suggestion">{{ g('listSupporting') }}</Chip>
        <Chip kind="suggestion" disabled>{{ g('disabled') }}</Chip>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-cards">
      <h2 id="g-cards">{{ g('cards') }}</h2>
      <div class="m3-gallery__grid">
        <Card v-for="variant in (['elevated', 'filled', 'outlined'] as const)" :key="variant" :variant="variant">
          <h3 class="m3-gallery__card-title">{{ g('cardTitle') }}</h3>
          <p>{{ g('cardBody') }}</p>
        </Card>
        <Card variant="outlined" clickable>
          <span class="m3-gallery__card-title">{{ g('listHeadline2') }}</span>
          <span>{{ g('listSupporting2') }}</span>
        </Card>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-lists">
      <h2 id="g-lists">{{ g('lists') }}</h2>
      <div class="m3-gallery__grid">
        <List :label="g('lists')">
          <ListItem :headline="g('listHeadline')" />
          <ListItem :headline="g('listHeadline')" :supporting="g('listSupporting')" interactive selected />
          <ListItem :headline="g('listHeadline2')" :overline="g('settings')" :supporting="g('listSupporting2')" interactive />
        </List>
        <List segmented :label="g('settings')">
          <ListItem :headline="g('notify')" interactive>
            <template #trailing><Switch v-model="notify"><span class="m3-visually-hidden">{{ g('notify') }}</span></Switch></template>
          </ListItem>
          <ListItem :headline="g('listHeadline')" :supporting="g('listSupporting')" trailing-text="09:12" interactive selected />
          <ListItem :headline="g('disabled')" interactive disabled />
        </List>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-fields">
      <h2 id="g-fields">{{ g('fields') }}</h2>
      <div class="m3-gallery__grid">
        <TextField v-model="name" :label="g('name')" :supporting="g('nameHelp')" :maxlength="40" />
        <TextField v-model="named" :label="g('name')" :icon="person" />
        <TextField v-model="password" :label="g('password')" type="password" :error="g('passwordError')">
          <template #trailing><IconButton :icon="visibility" :label="g('password')" /></template>
        </TextField>
        <TextField model-value="" :label="g('disabled')" disabled />
        <TextField v-model="name" :label="g('name')" :supporting="g('nameHelp')" />
        <TextField v-model="named" :label="g('name')" :icon="search" />
        <TextField v-model="password" :label="g('password')" type="password" :error="g('passwordError')" />
        <TextField model-value="" :label="g('disabled')" disabled />
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-selection">
      <h2 id="g-selection">{{ g('selection') }}</h2>
      <div class="m3-gallery__row">
        <Switch v-model="notify">{{ g('notify') }}</Switch>
        <Switch v-model="receipts">{{ g('receipts') }}</Switch>
        <Switch v-model="icons" icons>{{ g('favourite') }}</Switch>
        <Switch :model-value="false" disabled>{{ g('disabled') }}</Switch>
      </div>
      <div class="m3-gallery__row">
        <Checkbox v-model="agree">{{ g('receipts') }}</Checkbox>
        <Checkbox :model-value="false" indeterminate>{{ g('notify') }}</Checkbox>
        <Checkbox :model-value="false" error>{{ g('passwordError') }}</Checkbox>
        <Checkbox :model-value="true" disabled>{{ g('disabled') }}</Checkbox>
      </div>
      <div class="m3-gallery__row">
        <RadioGroup v-model="radio" :label="g('selection')" :options="[{ value: 'a', label: g('notify') }, { value: 'b', label: g('receipts') }, { value: 'c', label: g('disabled'), disabled: true }]" />
        <RadioGroup model-value="" error :label="g('passwordError')" :options="[{ value: 'a', label: g('passwordError') }]" />
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-choices">
      <h2 id="g-choices">{{ g('choices') }}</h2>
      <div class="m3-gallery__stack">
        <ChoiceGroup v-model="mode" :label="g('mode')" :options="[{ value: 'standard', label: g('standard') }, { value: 'maximum', label: g('maximum') }, { value: 'off', label: g('disabled'), disabled: true }]" />
        <SelectableCards v-model="layout" :label="g('layout')" :options="[{ value: 'bubbles', label: g('bubbles'), description: g('listSupporting') }, { value: 'lines', label: g('lines'), description: g('listSupporting2') }]" />
        <Slider v-model="textSize" :label="g('textSize')" :stops="TEXT_SIZES" :value-text="percent" />
        <SwatchRow v-model="accent" :label="g('accent')" :options="accents" />
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-menus">
      <h2 id="g-menus">{{ g('menus') }}</h2>
      <div class="m3-gallery__anchor">
        <Button variant="outlined" :icon="moreVert" aria-haspopup="menu" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">{{ g('options') }}</Button>
        <Menu v-model:open="menuOpen" :label="g('options')">
          <MenuItem :icon="edit" trailing-text="Ctrl+E">{{ g('edit') }}</MenuItem>
          <MenuItem :icon="share">{{ g('share') }}</MenuItem>
          <MenuItem :checked="menuChecked" @select="menuChecked = !menuChecked">{{ g('receipts') }}</MenuItem>
          <MenuItem disabled>{{ g('disabled') }}</MenuItem>
        </Menu>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-tooltips">
      <h2 id="g-tooltips">{{ g('tooltips') }}</h2>
      <div class="m3-gallery__row m3-gallery__row--tall">
        <Tooltip :text="g('tooltipText')">
          <template #default="{ describedby }">
            <IconButton :icon="settings" :label="g('settings')" :aria-describedby="describedby" />
          </template>
        </Tooltip>
        <Tooltip :text="g('cardBody')" :subhead="g('tooltipSubhead')">
          <template #default="{ describedby }">
            <Button variant="text" :aria-describedby="describedby">{{ g('cardTitle') }}</Button>
          </template>
        </Tooltip>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-snackbars">
      <h2 id="g-snackbars">{{ g('snackbars') }}</h2>
      <div class="m3-gallery__row">
        <Button variant="tonal" @click="snackbar = true">{{ g('showSnackbar') }}</Button>
      </div>
      <Snackbar v-model:open="snackbar" :message="g('snackbarMessage')" :action="g('undo')" closable />
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-progress">
      <h2 id="g-progress">{{ g('progress') }}</h2>
      <div class="m3-gallery__stack">
        <Progress :label="g('uploading')" :value="progress" />
        <Progress :label="g('uploading')" :value="progress" wavy />
        <Progress :label="g('loadingLabel')" />
        <Progress :label="g('loadingLabel')" wavy />
      </div>
      <div class="m3-gallery__row">
        <Progress kind="circular" :label="g('uploading')" :value="progress" />
        <Progress kind="circular" :label="g('uploading')" :value="progress" wavy />
        <Progress kind="circular" :label="g('loadingLabel')" />
        <Progress kind="circular" :label="g('loadingLabel')" wavy />
        <ButtonGroup kind="standard" size="s" :label="g('progress')">
          <Button variant="tonal" @click="progress = Math.max(0, progress - 0.2)">{{ step(-0.2) }}</Button>
          <Button variant="tonal" @click="progress = Math.min(1, progress + 0.2)">{{ step(0.2) }}</Button>
        </ButtonGroup>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-loading">
      <h2 id="g-loading">{{ g('loading') }}</h2>
      <div class="m3-gallery__row">
        <LoadingIndicator :label="g('loadingLabel')" />
        <LoadingIndicator :label="g('loadingLabel')" contained />
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-navigation">
      <h2 id="g-navigation">{{ g('navigation') }}</h2>
      <div class="m3-gallery__stack">
        <NavigationBar v-model="destination" :items="navItems" :label="g('navigation')" />
        <NavigationBar v-model="destination" :items="navItems" :label="g('navigation')" layout="horizontal" />
      </div>
      <div class="m3-gallery__row m3-gallery__row--top">
        <NavigationRail v-model="destination" :items="navItems" :label="g('navigation')">
          <template #top>
            <IconButton :icon="menu" :label="g('openMenu')" />
            <Fab :icon="edit" :label="g('newChat')" color="tertiary-container" />
          </template>
        </NavigationRail>
        <NavigationRail v-model="destination" :items="navItems" :label="g('navigation')" expanded>
          <template #top>
            <Fab :icon="edit" :label="g('newChat')" color="tertiary-container" extended />
          </template>
        </NavigationRail>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-app-bars">
      <h2 id="g-app-bars">{{ g('appBars') }}</h2>
      <div class="m3-gallery__stack">
        <TopAppBar v-for="variant in (['small', 'center', 'medium', 'large'] as const)" :key="variant" :variant="variant" :level="3" :title="g('appBarTitle')" :subtitle="variant === 'small' ? '' : g('appBarSubtitle')">
          <template #leading><IconButton :icon="arrowBack" :label="g('back')" /></template>
          <template #trailing>
            <IconButton :icon="search" :label="g('search')" />
            <IconButton :icon="moreVert" :label="g('more')" />
          </template>
        </TopAppBar>
      </div>
    </section>

    <section class="m3-gallery__section" aria-labelledby="g-surfaces">
      <h2 id="g-surfaces">{{ g('surfaces') }}</h2>
      <div class="m3-gallery__row">
        <Surface v-for="(level, i) in (['lowest', 'low', 'container', 'high', 'highest'] as const)" :key="level" class="m3-gallery__swatch" :level="level" :elevation="(i as 0 | 1 | 2 | 3 | 4)" shape="large">{{ level }}</Surface>
        <Badge />
        <Badge :count="7" />
        <Badge :count="1200" />
      </div>
    </section>
    <section class="m3-gallery__section" aria-labelledby="g-sheets">
      <h2 id="g-sheets">{{ g('sheets') }}</h2>
      <div class="m3-gallery__row">
        <Button variant="tonal" data-gallery-sheet="content" @click="sheet = 'content'">{{ g('openSheet') }}</Button>
        <Button variant="tonal" data-gallery-sheet="half" @click="sheet = 'half'">{{ g('openTallSheet') }}</Button>
        <MenuSelect v-model="range" :options="RANGES.map((value) => ({ value, label: g(value) }))" :label="g('options')" data-gallery-select />
      </div>
      <Sheet :open="sheet === 'content'" :title="g('sheetTitle')" @close="sheet = 'none'">
        <p>{{ g('sheetBody') }}</p>
        <template #actions>
          <Button variant="text" @click="sheet = 'none'">{{ g('cancel') }}</Button>
          <Button variant="text" @click="sheet = 'none'">{{ g('remove') }}</Button>
        </template>
      </Sheet>
      <Sheet :open="sheet === 'half'" :title="g('lists')" detent="half" @close="sheet = 'none'">
        <List :label="g('lists')">
          <ListItem v-for="n in 12" :key="n" :headline="`${g('listHeadline')} ${n}`" :supporting="g('listSupporting')" />
        </List>
      </Sheet>
    </section>
  </main>
</template>

<style>
@layer components {
  .m3-gallery {
    min-block-size: 100vh;
    padding-block-end: var(--s-64);
    background-color: var(--c-surface);
    color: var(--c-on-surface);
    font-family: var(--font);
  }

  .m3-gallery__bar,
  .m3-gallery__section {
    padding-inline: var(--s-16);
  }

  .m3-gallery__bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-16);
  }

  .m3-gallery__note {
    color: var(--c-on-surface-variant);
    font-size: var(--t-body-small-size);
    line-height: var(--t-body-small-line-height);
  }

  .m3-gallery__section h2 {
    margin: var(--s-32) 0 var(--s-12);
    font-size: var(--t-title-large-size);
    font-weight: var(--t-title-large-weight);
    line-height: var(--t-title-large-line-height);
  }

  .m3-gallery__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-8);
    margin-block-end: var(--s-12);
  }

  .m3-gallery__row--tall {
    padding-block-start: var(--s-64);
  }

  .m3-gallery__row--top {
    align-items: flex-start;
  }

  .m3-gallery__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
    gap: var(--s-16);
  }

  .m3-gallery__stack {
    display: flex;
    flex-direction: column;
    gap: var(--s-24);
    margin-block-end: var(--s-12);
  }

  .m3-gallery__anchor {
    position: relative;
    display: inline-block;
    margin-block-end: var(--s-64);
  }

  .m3-gallery__card-title {
    display: block;
    margin: 0 0 var(--s-8);
    font-size: var(--t-title-medium-size);
    font-weight: var(--t-title-medium-weight);
    line-height: var(--t-title-medium-line-height);
  }

  .m3-gallery__swatch {
    padding: var(--s-16);
  }
}
</style>
