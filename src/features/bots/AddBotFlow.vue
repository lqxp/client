<script setup lang="ts">
/**
 * Add a bot, starting from the bot (its profile card, its link or the
 * directory), in one sheet: the bot and what it asks for; where, among the
 * places this person administers; which rooms of a Kêr; what it may do;
 * a last look. An admin can only take permissions away from the bot's
 * request, never add to it. Editing a bot already added starts at "rooms".
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import Checkbox from "@/ui/m3/Checkbox.vue";
import RadioGroup from "@/ui/m3/RadioGroup.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import SelectableCards from "@/ui/m3/SelectableCards.vue";
import Sheet from "@/ui/m3/Sheet.vue";
import Switch from "@/ui/m3/Switch.vue";
import TextField from "@/ui/m3/TextField.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { link, lock, search } from "@/ui/icons/symbols";
import BadgeList from "@/ui/BadgeList.vue";
import { BOT_PERMISSION_GROUPS, allowedBy, botBadges, type BotCard, type BotGrant, type BotPermission, type BotPlace, type BotPreset } from "./types";

export type AddBotStep = "bot" | "where" | "rooms" | "perms" | "confirm";

const props = withDefaults(
  defineProps<{
    open: boolean;
    bot: BotCard;
    places: readonly BotPlace[];
    editing?: boolean;
    /** Where the flow opens, and what is already chosen (editing, or a fixture). */
    start?: { step?: AddBotStep; placeId?: string; rooms?: readonly string[]; preset?: BotPreset; permissions?: readonly BotPermission[]; query?: string };
    busy?: boolean;
  }>(),
  { editing: false, start: () => ({}), busy: false },
);
const emit = defineEmits<{ add: [grant: BotGrant]; close: []; copyLink: [] }>();
const { t, locale } = useI18n();
const sentence = (text: string): string => text.charAt(0).toLocaleUpperCase(locale.value) + text.slice(1);

const step = ref<AddBotStep>(props.start.step ?? (props.editing ? "rooms" : "bot"));
const query = ref(props.start.query ?? "");
const placeId = ref(props.start.placeId ?? "");
const rooms = ref<string[]>([...(props.start.rooms ?? [])]);
const preset = ref<BotPreset>(props.start.preset ?? "readReply");
const custom = ref<BotPermission[]>([...(props.start.permissions ?? props.bot.requests)]);

const fold = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const shown = computed(() => {
  const words = fold(query.value).split(/\s+/).filter(Boolean);
  return [...props.places].sort((a, b) => b.activeAtMs - a.activeAtMs).filter((p) => words.every((w) => fold(p.name).includes(w)));
});
const placeOptions = computed(() => shown.value.map((p) => ({ value: p.id, label: p.name })));
const placeOf = (id: string) => props.places.find((p) => p.id === id) ?? shown.value[0]!;
const place = computed(() => props.places.find((p) => p.id === placeId.value) ?? null);
const permissions = computed<BotPermission[]>(() => (preset.value === "custom" ? custom.value : allowedBy(preset.value, props.bot.requests)));
const presets = computed(() =>
  (["readReply", "moderation", "custom"] as const).map((v) => ({
    value: v,
    label: t(`bots.flow.preset.${v}.label`),
    description: t(`bots.flow.preset.${v}.hint`),
    disabled: v !== "custom" && allowedBy(v, props.bot.requests).length === 0,
  })),
);
const groups = computed(() =>
  (Object.keys(BOT_PERMISSION_GROUPS) as (keyof typeof BOT_PERMISSION_GROUPS)[])
    .map((id) => ({ id, permissions: BOT_PERMISSION_GROUPS[id].filter((p) => props.bot.requests.includes(p)) }))
    .filter((g) => g.permissions.length > 0),
);
const list = (perms: readonly BotPermission[]): string => perms.map((p) => t(`bots.flow.perm.${p}`)).join(", ");
const roomNames = computed(() => (place.value?.rooms ?? []).filter((r) => rooms.value.includes(r.id)).map((r) => r.name).join(", "));

const ORDER: readonly AddBotStep[] = ["bot", "where", "rooms", "perms", "confirm"];
const first = computed<AddBotStep>(() => (props.editing ? "rooms" : "bot"));
const needsRooms = computed(() => (place.value?.rooms?.length ?? 0) > 0);
const ready = computed(() => {
  if (step.value === "where") return place.value !== null;
  if (step.value === "rooms") return !needsRooms.value || rooms.value.length > 0;
  if (step.value === "perms") return permissions.value.length > 0;
  return true;
});

function go(by: 1 | -1): void {
  let i = ORDER.indexOf(step.value) + by;
  if (ORDER[i] === "rooms" && !needsRooms.value) i += by;
  if (ORDER[i] === "where" && props.editing) i += by;
  const next = ORDER[i];
  if (next) step.value = next;
}

function next(): void {
  if (!ready.value || props.busy) return;
  if (step.value === "confirm" && place.value) emit("add", { placeId: place.value.id, rooms: [...rooms.value], permissions: [...permissions.value] });
  else go(1);
}

function toggle<T>(values: T[], value: T, on: boolean): T[] {
  return on ? [...values, value] : values.filter((v) => v !== value);
}
</script>

<template>
  <Sheet :open="props.open" :title="t(`bots.flow.title.${step}`, { bot: props.bot.name, place: place?.name ?? '' })" :detent="step === 'where' ? 'half' : 'content'" :data-add-bot="step" @close="emit('close')">
    <div class="add-bot">
      <template v-if="step === 'bot'">
        <div class="add-bot__who">
          <Avatar :name="props.bot.name" :src="props.bot.avatarSrc" :accent="props.bot.accent" size="lg" />
          <div class="add-bot__who-text">
            <strong class="add-bot__name">{{ props.bot.name }}</strong>
            <BadgeList :badges="botBadges(props.bot.certified)" :label="t('bots.kind')" />
          </div>
        </div>
        <p>{{ props.bot.description }}</p>
        <section v-if="props.bot.commands.length" aria-labelledby="add-bot-commands">
          <h3 id="add-bot-commands" class="add-bot__label">{{ t("bots.profile.commands") }}</h3>
          <dl class="add-bot__commands">
            <div v-for="c in props.bot.commands" :key="c.name">
              <dt>/{{ c.name }}</dt>
              <dd>{{ c.description }}</dd>
            </div>
          </dl>
        </section>
        <p class="add-bot__asks"><strong>{{ t("bots.flow.asks") }}</strong> {{ list(props.bot.requests) }}</p>
      </template>

      <template v-else-if="step === 'where'">
        <div v-if="!props.places.length" class="add-bot__none" data-add-bot-none>
          <MaterialSymbol class="m3-icon add-bot__none-icon" :icon="lock" />
          <h3 class="add-bot__name">{{ t("bots.flow.none.title") }}</h3>
          <p>{{ t("bots.flow.none.body", { bot: props.bot.name }) }}</p>
          <Button variant="tonal" :icon="link" @click="emit('copyLink')">{{ t("bots.flow.none.copyLink") }}</Button>
        </div>
        <template v-else>
          <TextField v-model="query" type="search" :icon="search" :label="t('bots.flow.search')" :counter="false" />
          <p class="add-bot__hint">{{ t("bots.flow.adminOnly") }} {{ t("bots.flow.count", { count: String(shown.length) }) }}</p>
          <RadioGroup v-if="shown.length" v-model="placeId" :options="placeOptions" :label="t('bots.flow.title.where', { bot: props.bot.name })">
            <template #row="{ option }">
              <Avatar :name="option.label" :accent="placeOf(option.value).accent" size="md" :square="placeOf(option.value).kind !== 'group'" />
              <span class="add-bot__place-text">
                <span class="add-bot__place-name m3-ellipsis">{{ option.label }}</span>
                <span class="add-bot__place-kind">{{ t(`bots.flow.kind.${placeOf(option.value).kind}`) }}</span>
              </span>
            </template>
          </RadioGroup>
          <p v-else class="add-bot__hint">{{ t("bots.flow.noMatch", { query }) }}</p>
        </template>
      </template>

      <template v-else-if="step === 'rooms'">
        <p>{{ t("bots.flow.roomsHint") }}</p>
        <fieldset class="add-bot__rooms">
          <legend class="add-bot__label">{{ t("bots.flow.roomsLabel") }}</legend>
          <Checkbox v-for="r in place?.rooms ?? []" :key="r.id" :model-value="rooms.includes(r.id)" @update:model-value="rooms = toggle(rooms, r.id, $event)">{{ r.name }}</Checkbox>
        </fieldset>
      </template>

      <template v-else-if="step === 'perms'">
        <SelectableCards v-model="preset" :options="presets" :label="t('bots.flow.title.perms', { bot: props.bot.name })" />
        <p class="add-bot__hint">{{ t("bots.flow.requested", { bot: props.bot.name, list: list(props.bot.requests) }) }} {{ t("bots.flow.onlyLess") }}</p>
        <div v-if="preset === 'custom'" class="add-bot__custom">
          <section v-for="g in groups" :key="g.id" :aria-labelledby="`perm-group-${g.id}`">
            <h3 :id="`perm-group-${g.id}`" class="add-bot__label">{{ t(`bots.flow.group.${g.id}`) }}</h3>
            <List segmented :label="t(`bots.flow.group.${g.id}`)">
              <ListItem v-for="p in g.permissions" :key="p" :headline="sentence(t(`bots.flow.perm.${p}`))">
                <template #trailing>
                  <Switch :name="`perm-${p}`" :model-value="custom.includes(p)" @update:model-value="custom = toggle(custom, p, $event)"><span class="m3-visually-hidden">{{ t(`bots.flow.perm.${p}`) }}</span></Switch>
                </template>
              </ListItem>
            </List>
          </section>
        </div>
        <p v-else class="add-bot__asks"><strong>{{ t("bots.flow.allowed") }}</strong> {{ list(permissions) }}</p>
      </template>

      <template v-else>
        <dl class="add-bot__summary">
          <dt>{{ t("bots.flow.summary.bot") }}</dt>
          <dd>{{ props.bot.name }}</dd>
          <dt>{{ t("bots.flow.summary.where") }}</dt>
          <dd>{{ needsRooms ? `${place?.name} · ${roomNames}` : place?.name }}</dd>
          <dt>{{ t("bots.flow.summary.can") }}</dt>
          <dd>{{ list(permissions) }}</dd>
        </dl>
        <p class="add-bot__honest">{{ needsRooms ? t("bots.flow.honest") : t("bots.flow.honestPlace", { place: place?.name ?? "" }) }}</p>
      </template>
    </div>
    <template v-if="props.places.length || step === 'bot'" #actions>
      <Button v-if="step !== first" variant="text" :disabled="props.busy" @click="go(-1)">{{ t("bots.flow.back") }}</Button>
      <Button :size="step === 'confirm' ? 'm' : 's'" :disabled="props.busy || !ready" @click="next">{{ step === "confirm" ? (props.editing ? t("bots.flow.save") : t("bots.flow.add")) : t("bots.flow.next") }}</Button>
    </template>
  </Sheet>
</template>

<style>
@layer components {
  .add-bot {
    display: flex;
    flex-direction: column;
    gap: var(--s-16);
    font: var(--t-body-medium);
  }

  .add-bot p {
    margin: 0;
  }

  .add-bot__who {
    display: flex;
    align-items: center;
    gap: var(--s-16);
  }

  .add-bot__who-text {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
  }

  .add-bot__name {
    margin: 0;
    font: var(--t-title-large);
  }

  .add-bot__label {
    margin: 0 0 var(--s-8);
    padding: 0;
    font: var(--t-title-small);
  }

  .add-bot__commands {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: var(--s-4) var(--s-12);
    margin: 0;
  }

  .add-bot__commands div {
    display: contents;
  }

  .add-bot__commands dt {
    font-weight: var(--t-body-medium-weight-emphasized);
  }

  .add-bot__commands dd {
    margin: 0;
    color: var(--c-on-surface-variant);
  }

  .add-bot__asks,
  .add-bot__honest {
    padding: var(--s-12) var(--s-16);
    border-radius: var(--r-large);
    background-color: var(--c-surface-container-highest);
  }

  .add-bot__hint {
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }

  .add-bot__place-text {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-inline-size: 0;
  }

  .add-bot__place-name {
    font: var(--t-body-large);
  }

  .add-bot__place-kind {
    color: var(--c-on-surface-variant);
    font: var(--t-body-small);
  }

  .m3-radio.is-on .add-bot__place-kind {
    color: inherit;
  }

  .add-bot__rooms {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    margin: 0;
    padding: 0;
    border: 0;
  }

  .add-bot__custom {
    display: flex;
    flex-direction: column;
    gap: var(--s-16);
  }

  .add-bot__custom section {
    display: flex;
    flex-direction: column;
    gap: var(--s-8);
  }

  .add-bot__summary {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: var(--s-8) var(--s-16);
    margin: 0;
  }

  .add-bot__summary dt {
    color: var(--c-on-surface-variant);
  }

  .add-bot__summary dd {
    margin: 0;
  }

  .add-bot__none {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-12);
  }

  .add-bot__none-icon {
    color: var(--c-on-surface-variant);
    --_icon: var(--s-32);
  }
}
</style>
