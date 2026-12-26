<script setup lang="ts">
/** A badge's art as a plain icon, without a plate. Decorative: its name sits next to it, in a tooltip or a sheet. */
import { computed } from "vue";
import { badgeArt } from "@/config/badges";

const props = withDefaults(defineProps<{ badge: string; small?: boolean }>(), { small: false });
const src = computed(() => badgeArt(props.badge, props.small));
const size = computed(() => (props.small ? 16 : 24));
</script>

<template>
  <img v-if="src" class="badge-icon" :src="src" alt="" :width="size" :height="size" draggable="false" />
</template>
