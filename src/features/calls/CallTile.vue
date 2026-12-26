<script setup lang="ts">
/**
 * One person of the call: a round face, or the camera as a rounded square,
 * and the name under it. Its size is given (`d`), never found: who speaks
 * gets a ring and a heavier name, and nothing around moves.
 */
import { computed, ref, watchEffect } from "vue";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { micOff, warning } from "@/ui/icons/symbols";
import type { CallPerson } from "./types";

const props = withDefaults(
  defineProps<{
    person: CallPerson;
    /** Diameter of the face. */
    d: number;
    /** Width the name may take; the face's own when left out. */
    room?: number;
    self?: boolean;
    /** The one in the large place. */
    large?: boolean;
    /** Beside a shared screen on a computer: the name stands after the face. */
    row?: boolean;
    /** The size of the text, 1 at 16 px. */
    text?: number;
  }>(),
  { room: 0, self: false, large: false, row: false, text: 1 }
);
const { t } = useI18n();
const video = ref<HTMLVideoElement | null>(null);
watchEffect(() => {
  if (video.value && video.value.srcObject !== props.person.stream) video.value.srcObject = props.person.stream;
});
/** Too long: the first name, then "…". */
// a letter is counted as 0.6 of the text size; the ellipsis catches the rest.
const short = computed(() => {
  const wide = (props.person.name.length * 0.6 + (props.person.muted ? 1.5 : 0)) * (props.large ? 16 : 14.5) * props.text;
  return props.room && wide > props.room ? (props.person.name.trim().split(/\s+/)[0] ?? props.person.name) : props.person.name;
});
</script>

<template>
  <div
    :class="['call-tile', { 'is-speaking': person.speaking, 'is-large': large, 'is-camera': person.stream, 'is-row': row }]"
    :style="{ '--_d': `${d}px`, '--_room': `${Math.max(d, room ?? 0)}px` }"
    :data-call-tile="person.id"
  >
    <span class="call-tile__face motion-state">
      <video v-if="person.stream" ref="video" :class="['call-tile__media', { 'is-mirror': self }]" autoplay playsinline :muted="self" :aria-label="self ? t('call.localVideo') : t('call.remoteVideo', { name: person.name })" :data-call-remote-video="self ? undefined : ''" />
      <Avatar v-else class="call-tile__avatar" :name="person.face?.name || person.name" :src="person.face?.src ?? ''" :accent="person.accent" />
      <span v-if="person.trust === 'changed'" class="call-tile__changed"><MaterialSymbol class="m3-icon" :icon="warning" :label="t('call.keyChanged')" /></span>
    </span>
    <span class="call-tile__name">
      <MaterialSymbol v-if="person.muted" class="m3-icon call-tile__muted" :icon="micOff" :label="t('call.peer.muted', { name: person.name })" />
      <span class="m3-ellipsis" :title="short === person.name ? undefined : person.name">{{ short }}</span>
    </span>
  </div>
</template>

<style>
@layer components {
  .call-tile {
    display: grid;
    flex: none;
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    inline-size: max-content;
    min-inline-size: var(--_d);
    max-inline-size: var(--_room);
    color: var(--_ink);
  }

  /* The ring stands outside the face, so nobody grows by speaking. */
  .call-tile__face {
    position: relative;
    display: block;
    inline-size: var(--_d);
    block-size: var(--_d);
    border-radius: 50%;
    outline: max(3px, calc(var(--_d) * 0.036)) solid transparent;
    outline-offset: var(--u);
  }

  .call-tile.is-speaking .call-tile__face {
    outline-color: var(--status-free);
  }

  .call-tile.is-camera .call-tile__face {
    border-radius: calc(var(--_d) * 0.28);
  }

  .call-tile .call-tile__avatar {
    --_size: var(--_d);
    --_type: calc(var(--_d) * 0.36);
  }

  .call-tile__media {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    border-radius: inherit;
    object-fit: cover;
  }

  .call-tile__media.is-mirror {
    scale: -1 1;
  }

  .call-tile__changed {
    position: absolute;
    inset-block-end: -2%;
    inset-inline-end: -2%;
    display: grid;
    place-items: center;
    inline-size: 32px;
    block-size: 32px;
    border: 2px solid var(--_f);
    border-radius: 50%;
    background-color: var(--c-warning);
    color: var(--c-on-warning);
    --_icon: 18px;
  }

  .call-tile__name {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: calc(4 * var(--u));
    max-inline-size: 100%;
    margin-block-start: calc(8 * var(--u));
    font-size: calc(14.5 * var(--t));
    font-weight: var(--place-label);
    line-height: var(--sheet-line);
    --_icon: calc(18 * var(--t));
  }

  .call-tile__name > .m3-ellipsis {
    min-inline-size: 0;
  }

  .call-tile.is-large .call-tile__name {
    margin-block-start: calc(12 * var(--u) + var(--_d) * 0.02);
    font-size: calc(16 * var(--t));
  }

  .call-tile.is-speaking .call-tile__name {
    font-weight: var(--sheet-bold);
  }

  .call-tile.is-row {
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: calc(9 * var(--u));
    inline-size: 100%;
    max-inline-size: none;
  }

  .call-tile.is-row .call-tile__name {
    justify-content: flex-start;
    justify-self: stretch;
    margin: 0;
    font-size: calc(17 * var(--t));
  }

  .is-lost .call-tile__face {
    opacity: 0.4;
    outline-color: transparent;
  }
}
</style>
