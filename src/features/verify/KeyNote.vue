<script setup lang="ts">
/** The mark of a changed key beside the words that explain it. */
import { shieldArt } from "@/config/badges";
</script>

<template>
  <div class="key-note">
    <img :src="shieldArt('key-changed', false)" alt="" width="56" height="56" />
    <slot />
  </div>
</template>

<style>
@layer components {
  .key-note {
    display: flex;
    align-items: center;
    gap: var(--s-16);
  }

  .key-note > img {
    flex: none;
  }

  .key-note > p {
    margin: 0;
    font: var(--t-body-large);
  }
}
</style>
