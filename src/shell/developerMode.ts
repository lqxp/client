/** Developer mode: shows the Developer section. This device only; it never overrides a feature flag. */
import { ref, watch } from "vue";
import { APP_STORAGE_PREFIX } from "@/bootstrap/storage";

const KEY = `${APP_STORAGE_PREFIX}developer`;
const read = (): boolean => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

export const developerMode = ref(read());
watch(developerMode, (on) => {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // kept for this session only
  }
});
