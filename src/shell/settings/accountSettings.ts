/** The account's and this device's settings, read when a page opens; every change is saved at once. */
import { ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import type { AccountSettings, SettingsView } from "@/qxp2/protocol";
import { errorText } from "@/shell/errors";

export function useAccountSettings() {
  const { t } = useI18n();
  const view = ref<SettingsView | null>(null);
  const busy = ref(false);
  const error = ref("");

  async function run(action: () => Promise<SettingsView>): Promise<boolean> {
    busy.value = true;
    error.value = "";
    try {
      view.value = await action();
      return true;
    } catch (err) {
      error.value = errorText(t, errorCode(err));
      return false;
    } finally {
      busy.value = false;
    }
  }

  function change<K extends keyof AccountSettings>(key: K, value: AccountSettings[K]): void {
    const current = view.value?.account;
    if (current) void run(() => session.settings.set({ ...current, [key]: value }));
  }

  void run(session.settings.get);
  return { view, busy, error, run, change };
}
