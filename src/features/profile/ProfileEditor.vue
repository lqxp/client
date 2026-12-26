<script setup lang="ts">
/**
 * Our profile, edited in place: the page is what contacts receive, and each
 * part of it is the control that changes it. How long a status lasts is in
 * the status menu. Colours are read from our own pictures, on this device.
 * One bar saves everything, and it is there only while something changed.
 * There is no automatic presence: the status is what the user sets, and
 * "Invisible" sends none at all.
 */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "@/composables/useI18n";
import { ACCENT_SEEDS } from "@/design/accents.generated";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import { profiles } from "@/qxp2/store/profile";
import { avatars, avatarUrl } from "@/qxp2/store/avatars";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { add as addSymbol, deleteSymbol, edit, link as linkIcon, photoCamera } from "@/ui/icons/symbols";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import SwatchRow from "@/ui/m3/SwatchRow.vue";
import MotionTransition from "@/ui/motion/MotionTransition.vue";
import { AvatarImageError, encodeAvatar } from "./avatarImage";
import { encodeBanner } from "./bannerImage";
import { distinctColours, pictureColours } from "./pictureColours";
import BannerSettings from "./BannerSettings.vue";
import LinkField from "./LinkField.vue";
import ProfilePile from "./ProfilePile.vue";
import { tones } from "./tones";
import { useHue } from "./useHue";
import StatusSheet from "./StatusSheet.vue";
import StatusTab from "./StatusTab.vue";
import { accentHex, accentOfHex, draftOf, linkProblem, nameFit, profileOf, profileProblem, STATUS_LIFETIMES, type ProfileDraft } from "./profileDraft";
import "./profileTalk.css";

type Part = "avatar" | "banner";
/** A picture not saved yet; `bytes: null` removes the one we have. */
interface Pending {
  readonly bytes: Uint8Array | null;
  readonly url: string;
}

const LIFETIME_KEYS = ["never", "hour1", "hour8", "day1", "week1"] as const;
/** The core allows 4 links; more rows would only be refused. */
const MAX_LINK_ROWS = 4;
const MAX_OWN = 5;
const TONES = Object.entries(ACCENT_SEEDS).map(([name, color]) => ({ name, color }));

const { t } = useI18n();
const draft = ref<ProfileDraft | null>(null);
const kept = ref("");
const pending = ref<Record<Part, Pending | null>>({ avatar: null, banner: null });
const banner = ref("");
const busy = ref(false);
const working = ref(false);
const saved = ref(false);
const error = ref("");
const palette = ref<string[]>([]);
const statusOpen = ref(false);
const avatarInput = useTemplateRef<HTMLInputElement>("avatarInput");

const shownAvatar = computed(() => pending.value.avatar?.url ?? avatars.state.own);
const shownBanner = computed(() => pending.value.banner?.url ?? banner.value);
const changed = computed(() => draft.value !== null && (JSON.stringify(draft.value) !== kept.value || pending.value.avatar !== null || pending.value.banner !== null));
const problem = computed(() => (draft.value ? profileProblem(draft.value) : null));
/** A status that others see; only then does the cloud hold text and a lifetime apply. */
const active = computed(() => draft.value !== null && draft.value.status !== "none" && draft.value.status !== "invisible");
const lifetimes = computed(() => [
  ...(draft.value?.lifetimeMs === null ? [{ value: null, label: t("profileEditor.clear.kept") }] : []),
  ...STATUS_LIFETIMES.map((value, i) => ({ value, label: t(`profileEditor.clear.${LIFETIME_KEYS[i] ?? "never"}`) })),
]);

const accent = computed(() => (draft.value?.accent == null ? "" : accentHex(draft.value.accent)));
/** The colour found on arrival stays offered: choosing another must not make it vanish. */
const arrival = ref("");
/** Our own colours first (the saved one, then the pictures'), then the accent tones; none twice. */
const swatches = computed(() => {
  const own = distinctColours([arrival.value, ...palette.value].filter(Boolean)).slice(0, MAX_OWN);
  const list = distinctColours([...own, ...TONES.map((tone) => tone.color)]);
  if (accent.value && !list.includes(accent.value)) list.splice(own.length, 0, accent.value);
  let n = 0;
  return [
    { value: "", label: t("profileEditor.accentClear"), color: "var(--c-outline)" },
    ...list.map((color) => {
      const tone = TONES.find((entry) => entry.color === color);
      return { value: color, label: tone ? t(`prefs.ap.accent.${tone.name}`) : t("profileEditor.accentSwatch", { n: String(++n) }), color };
    }),
  ];
});

/** The status tab wears the first sheet's tone, the profile's own colour. */
const tint = useTemplateRef<HTMLElement>("tint");
const { hue, theme } = useHue(tint, () => accent.value);
const tab = computed(() => tones(hue.value, theme.value, 1)[0]!);
const look = computed(() => ({
  "--_sheet": tab.value.fill,
  "--_sheet-ink": tab.value.ink,
  "--_fit": nameFit(draft.value?.displayName ?? ""),
  ...(accent.value ? { "--_accent": accent.value } : {}),
}));

/** The core keeps no block order yet: links are the one block of our own page. */
const blocks = computed(() => ({ links: (draft.value?.links ?? []).map((url) => ({ label: "", url })), badges: [] }));

/** The name is one line, however it wraps. */
function oneLine(event: Event): string {
  const field = event.target as HTMLTextAreaElement;
  field.value = field.value.replace(/\s*[\r\n]+\s*/g, " ");
  return field.value;
}

/** A sentence travels with a status: typing one while none is seen picks the plain one. */
function think(value: string): void {
  const d = draft.value;
  if (!d) return;
  d.statusText = value;
  if (d.statusText && !active.value) d.status = "online";
}

function drop(part: Part): void {
  const url = pending.value[part]?.url;
  if (url) URL.revokeObjectURL(url);
  pending.value[part] = null;
}

function showBanner(bytes: Uint8Array | null): void {
  if (banner.value) URL.revokeObjectURL(banner.value);
  banner.value = avatarUrl(bytes);
}

onMounted(async () => {
  try {
    draft.value = draftOf(await profiles.own());
    kept.value = JSON.stringify(draft.value);
    arrival.value = accent.value;
    showBanner(await profiles.banner());
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  }
});
onBeforeUnmount(() => {
  drop("avatar");
  drop("banner");
  showBanner(null);
});

let reading = 0;
watch([shownAvatar, shownBanner], async (urls) => {
  const mine = ++reading;
  const found = await pictureColours(urls.filter(Boolean));
  if (mine === reading) palette.value = found;
}, { immediate: true });

async function pick(part: Part, file: File): Promise<void> {
  error.value = "";
  saved.value = false;
  working.value = true;
  try {
    const bytes = await (part === "avatar" ? encodeAvatar : encodeBanner)(file);
    drop(part);
    pending.value[part] = { bytes, url: avatarUrl(bytes) };
  } catch (err) {
    error.value = t(`shell.avatar.error.${err instanceof AvatarImageError ? err.reason : "unreadable"}`);
  } finally {
    working.value = false;
  }
}

function pickAvatar(event: Event): void {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  const file = target.files?.[0];
  target.value = "";
  if (file) void pick("avatar", file);
}

function remove(part: Part): void {
  const had = part === "avatar" ? avatars.state.own : banner.value;
  drop(part);
  // Removing a picture that was only picked leaves nothing to save.
  if (had) pending.value[part] = { bytes: null, url: "" };
}

function undo(): void {
  drop("avatar");
  drop("banner");
  error.value = "";
  draft.value = JSON.parse(kept.value) as ProfileDraft;
}

async function save(): Promise<void> {
  const d = draft.value;
  if (!d || busy.value || !changed.value || profileProblem(d)) return;
  busy.value = true;
  error.value = "";
  saved.value = false;
  try {
    const { avatar, banner: picture } = pending.value;
    if (avatar) {
      await avatars.set(avatar.bytes);
      drop("avatar");
    }
    if (picture) {
      showBanner(await profiles.setBanner(picture.bytes));
      drop("banner");
    }
    draft.value = draftOf(await profiles.save(profileOf(d, Date.now())));
    kept.value = JSON.stringify(draft.value);
    saved.value = true;
  } catch (err) {
    const code = errorCode(err);
    if (code === "unsupported" && pending.value.avatar) error.value = t("shell.avatar.error.unavailable");
    else error.value = code === "invalid" && linkProblem(d) ? t("profileEditor.problem.link") : errorText(t, code);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <form v-if="draft" class="profile-page pf motion-appear" :style="look" novalidate data-profile-editor @submit.prevent="save" @input="saved = false">
    <BannerSettings :src="shownBanner" :disabled="busy || working" @pick="pick('banner', $event)" @remove="remove('banner')" />

    <div class="pf__top">
      <span class="pf__photo" data-avatar-settings :data-avatar-preview="shownAvatar ? 'image' : 'initials'">
        <Avatar :name="draft.displayName || '?'" :src="shownAvatar" accent="blue" size="xl" />
        <span class="profile-page__photo-tools">
          <IconButton variant="filled" size="s" :icon="shownAvatar ? edit : photoCamera" :label="shownAvatar ? t('shell.avatar.change') : t('shell.avatar.choose')" :disabled="busy || working" data-avatar-pick @click="avatarInput?.click()" />
          <IconButton v-if="shownAvatar" variant="tonal" size="s" :icon="deleteSymbol" :label="t('shell.avatar.remove')" :disabled="busy || working" data-avatar-remove @click="remove('avatar')" />
        </span>
        <input ref="avatarInput" class="m3-visually-hidden" type="file" accept="image/*" tabindex="-1" aria-hidden="true" data-avatar-input @change="pickAvatar" />
      </span>
      <div class="pf__say">
        <div ref="tint" class="pf__lead">
          <StatusTab :kind="draft.status" :text="draft.statusText" own :editing="statusOpen" @edit="statusOpen = true" @done="statusOpen = false" @type="think($event); saved = false" />
        </div>
        <span class="profile-card__name pf-grow">
          <span class="pf-grow__copy" aria-hidden="true">{{ draft.displayName || t('profileEditor.name') }} </span>
          <textarea :value="draft.displayName" rows="1" cols="1" dir="auto" :placeholder="t('profileEditor.name')" :aria-label="t('profileEditor.name')" :aria-invalid="problem === 'name' || undefined" autocomplete="nickname" spellcheck="false" data-profile-name @input="draft.displayName = oneLine($event)" @keydown.enter.prevent></textarea>
        </span>
        <div class="pf__sub">
          <input v-model="draft.pronouns" class="profile-page__pronouns" dir="auto" :placeholder="t('profileEditor.pronouns')" :aria-label="t('profileEditor.pronouns')" :aria-invalid="problem === 'pronouns' || undefined" autocomplete="off" data-profile-pronouns />
        </div>
      </div>
    </div>

    <span class="pf__about pf-grow">
      <span class="pf-grow__copy" aria-hidden="true">{{ draft.bio || t('profileEditor.bio') }} </span>
        <textarea v-model="draft.bio" rows="1" cols="1" dir="auto" :placeholder="t('profileEditor.bio')" :aria-label="t('profileEditor.bio')" :aria-invalid="problem === 'bio' || undefined" data-profile-bio></textarea>
    </span>
    <ProfilePile :blocks="blocks" own :keep="['links']" :colour="accent" :head="statusOpen">
      <template #head>
        <StatusSheet :kind="draft.status" :lifetime="draft.lifetimeMs" :lifetimes="lifetimes" @kind="draft.status = $event; saved = false" @lifetime="draft.lifetimeMs = $event; saved = false" />
      </template>
      <template #links>
        <TransitionGroup name="motion-rise">
          <LinkField v-for="(value, i) in draft.links" :key="i" class="pf__row motion-state" :url="value" :index="i + 1" @url="draft.links[i] = $event" @remove="draft.links.splice(i, 1); saved = false" />
        </TransitionGroup>
        <button v-if="draft.links.length < MAX_LINK_ROWS" type="button" class="pf__row profile-page__add m3-interactive m3-ring-in motion-state" :aria-label="t('profileEditor.linkAdd')" data-profile-link-add @click="draft.links.push('')">
          <MaterialSymbol class="m3-icon" :icon="linkIcon" /><MaterialSymbol class="m3-icon" :icon="addSymbol" />
        </button>
      </template>
    </ProfilePile>

    <div class="profile-page__extras">
      <SwatchRow class="motion-appear" :model-value="accent" :options="swatches" :label="t('profileEditor.accent')" data-profile-accent @update:model-value="draft.accent = accentOfHex($event); saved = false" />
    </div>

    <p v-if="error || problem" class="settings-block__error motion-appear" role="alert">{{ error || t(`profileEditor.problem.${problem}`) }}</p>
    <MotionTransition kind="rise">
      <div v-if="changed || working" class="profile-page__save">
        <span v-if="working" role="status">{{ t("shell.avatar.working") }}</span>
        <template v-if="changed">
          <Button variant="text" :disabled="busy" @click="undo">{{ t("shell.cancel") }}</Button>
          <Button variant="filled" type="submit" :disabled="busy || problem !== null" data-profile-save>{{ t("profileEditor.save") }}</Button>
        </template>
      </div>
    </MotionTransition>
    <p v-if="saved && !changed" class="settings-block__hint motion-appear" role="status" data-profile-saved>{{ t("profileEditor.saved") }}</p>
  </form>
  <p v-else-if="error" class="settings-block__error" role="alert">{{ error }}</p>
</template>

<style>
@layer components {
  .profile-page input,
  .profile-page textarea {
    box-sizing: border-box;
    min-inline-size: 0;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
  }

  .profile-page ::placeholder {
    color: var(--c-on-surface-variant);
    opacity: 1;
  }

  .profile-page :is(input, textarea):focus-visible {
    border-radius: var(--r-small);
    outline: var(--s-2) solid var(--c-secondary);
    outline-offset: var(--s-4);
  }

  /*
   * A field as large as its text, in every browser: an unseen copy of the
   * text sizes the box and the field lies over it.
   */
  .profile-page .pf-grow {
    display: grid;
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  .pf-grow__copy {
    grid-area: 1 / 1;
    visibility: hidden;
    white-space: pre-wrap;
  }

  .profile-page .pf-grow > textarea {
    grid-area: 1 / 1;
    overflow: hidden;
    inline-size: 0;
    min-inline-size: 100%;
    overflow-wrap: anywhere;
    resize: none;
  }

  /* The camera in the photo's lower right corner, the bin in its lower left: both inside it, clear of the name. */
  .profile-page__photo-tools {
    position: absolute;
    inset: auto 0 0;
    display: flex;
    flex-direction: row-reverse;
    justify-content: space-between;
  }

  .profile-page .profile-page__pronouns {
    flex: 1 1 6rem;
    min-block-size: var(--s-32);
    text-overflow: ellipsis;
  }

  .profile-page__extras {
    padding-inline: var(--s-4);
  }

  .profile-page__add {
    align-self: flex-start;
    padding: 0;
    border: 0;
    border-radius: var(--r-full);
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .profile-page__save {
    position: sticky;
    inset-block-end: var(--s-12);
    z-index: 1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    align-self: flex-end;
    justify-content: flex-end;
    gap: var(--s-8);
    padding: var(--s-4) var(--s-8);
    border: 1px solid transparent;
    border-radius: var(--r-full);
    background-color: var(--c-surface-container-high);
    box-shadow: var(--e-2);
    font: var(--t-body-medium);
  }
}
</style>
