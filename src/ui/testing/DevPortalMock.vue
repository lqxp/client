<script setup lang="ts">
/** The developer portal frame around one page, for the screenshot harness. Development only. */
import { ref } from "vue";
import DevPortalFrame from "@/features/devportal/DevPortalFrame.vue";
import type { PortalPage } from "@/features/devportal/types";

const props = defineProps<{ page: PortalPage }>();
const page = ref<PortalPage>(props.page);
</script>

<template>
  <DevPortalFrame v-model="page"><slot /></DevPortalFrame>
</template>
