/** The message whose info sheet is open (both the one-to-one screen and a group's menu set it). */
import { ref } from "vue";

export const infoFor = ref<string | null>(null);
