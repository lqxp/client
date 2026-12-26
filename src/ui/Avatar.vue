<script setup lang="ts">
/**
 * A person's picture, or their initials on a tonal container. A verified
 * contact's avatar takes the scalloped seal shape: the change of shape says
 * "checked" next to the words and the badge, never on its own.
 */
import { computed, ref, watch } from "vue";
import { initialsOf } from "@/utils/initials";
import "@/styles/shapes.css";

const props = withDefaults(
  defineProps<{
    name: string;
    src?: string;
    accent?: string;
    size?: "sm" | "md" | "row" | "lg" | "xl";
    verified?: boolean;
    /** Groups and channels: a rounded square, so a person never reads as a group. */
    square?: boolean;
  }>(),
  { src: "", accent: "blue", size: "md", verified: false, square: false }
);

const initials = computed(() => initialsOf(props.name));

/**
 * A src that 404s (expired room icon, revoked blob URL, offline avatar)
 * must not leave a blank circle: fall back to the default initials avatar,
 * exactly like a missing src. The flag resets whenever the src changes so a
 * fresh URL is always attempted.
 */
const failed = ref(false);
watch(
  () => props.src,
  () => {
    failed.value = false;
  }
);

const showImage = computed(() => Boolean(props.src) && !failed.value);
</script>

<template>
  <span
    class="avatar motion-shape"
    aria-hidden="true"
    :class="[`avatar--${size}`, showImage ? 'avatar--image' : `avatar--${accent}`, { 'is-verified': verified && !square, 'is-square': square }]"
    :data-initials="showImage ? undefined : initials"
  >
    <img v-if="showImage" :src="src" alt="" draggable="false" @error="failed = true" />
  </span>
</template>

<style>
@layer components {
  .avatar {
    display: inline-grid;
    flex: none;
    place-items: center;
    overflow: hidden;
    inline-size: var(--_size);
    block-size: var(--_size);
    clip-path: var(--polygon-circle);
    background-color: var(--_bg, var(--c-surface-container-highest));
    color: var(--_fg, var(--c-on-surface));
    font-family: var(--font);
    font-size: var(--_type);
    font-weight: var(--t-title-medium-weight-emphasized);
    user-select: none;
    --_size: var(--avatar-size-m);
    --_type: var(--t-title-small-size);
  }

  .avatar--sm {
    --_size: var(--avatar-size-s);
    --_type: var(--t-label-medium-size);
  }

  .avatar--row {
    --_size: var(--avatar-size-row);
    --_type: var(--t-title-medium-size);
  }

  .avatar--lg {
    --_size: var(--avatar-size-l);
    --_type: var(--t-title-large-size);
  }

  .avatar--xl {
    --_size: var(--avatar-size-xl);
    --_type: var(--t-display-small-size);
  }

  /* A picture stays as transparent as it is: the fill is for initials. */
  .avatar--image {
    background-color: transparent;
  }

  .avatar.is-square {
    clip-path: none;
    border-radius: var(--r-medium);
  }

  .avatar.is-verified {
    clip-path: var(--polygon-cookie-9);
  }

  /*
   * The initials stand in for a photo: drawn, not text, so a button around
   * the avatar is named after the person (WCAG 2.5.3 compares the name with
   * the visible text).
   */
  .avatar[data-initials]::before {
    content: attr(data-initials);
  }

  .avatar img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .avatar--amber { --_bg: var(--c-avatar-amber); --_fg: var(--c-on-avatar-amber); }
  .avatar--blue { --_bg: var(--c-avatar-blue); --_fg: var(--c-on-avatar-blue); }
  .avatar--green { --_bg: var(--c-avatar-green); --_fg: var(--c-on-avatar-green); }
  .avatar--olive { --_bg: var(--c-avatar-olive); --_fg: var(--c-on-avatar-olive); }
  .avatar--rose { --_bg: var(--c-avatar-rose); --_fg: var(--c-on-avatar-rose); }
  .avatar--slate { --_bg: var(--c-avatar-slate); --_fg: var(--c-on-avatar-slate); }
  .avatar--teal { --_bg: var(--c-avatar-teal); --_fg: var(--c-on-avatar-teal); }
  .avatar--copper { --_bg: var(--c-avatar-copper); --_fg: var(--c-on-avatar-copper); }
}
</style>
