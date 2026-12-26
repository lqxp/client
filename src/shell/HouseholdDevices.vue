<script setup lang="ts">
/**
 * "My devices": the devices of this account and how their conversation
 * certificates stand. `devices` is `null` while the core cannot list them;
 * this browser is then the only one shown, and nothing is guessed.
 */
import { computed } from "vue";
import { dateFormat } from "@/utils/intl";
import { useI18n } from "@/composables/useI18n";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { key, language, mobile2 } from "@/ui/icons/symbols";
import { deviceStatus, earliestExpiry, type CertificateStatus, type HouseholdDevice } from "@/qxp2/household";

const props = defineProps<{ devices: HouseholdDevice[] | null }>();
const { t, locale } = useI18n();

interface Row {
  id: string;
  headline: string;
  supporting: string;
  status: CertificateStatus | null;
  icon: typeof key;
}

const rows = computed<Row[]>(() => {
  if (!props.devices) return [{ id: "current", headline: t("shell.devices.thisDevice"), supporting: "", status: null, icon: language }];
  const date = dateFormat(locale.value, { dateStyle: "medium", timeZone: "UTC" });
  return props.devices.map((d) => {
    const expiry = earliestExpiry(d);
    const parts = [t(`shell.devices.role.${d.role}`), t("shell.devices.conversations", { count: String(d.certificates.length) })];
    if (expiry) parts.push(t("shell.devices.until", { date: date.format(expiry) }));
    return {
      id: d.id,
      headline: d.current ? t("shell.devices.thisDevice") : t(`shell.devices.role.${d.role}`),
      supporting: parts.join(" · "),
      status: deviceStatus(d),
      icon: d.current ? language : d.role === "authority" ? key : mobile2
    };
  });
});
</script>

<template>
  <div class="settings-block" data-household-devices>
    <h3 class="settings-block__label">{{ t("shell.devices.title") }}</h3>
    <p class="settings-block__hint">{{ t("shell.devices.hint") }}</p>
    <List segmented in-pane :label="t('shell.devices.title')">
      <ListItem
        v-for="row in rows"
        :key="row.id"
        :headline="row.headline"
        :supporting="row.supporting"
        :trailing-text="row.status ? t(`shell.devices.status.${row.status}`) : ''"
        :data-device-status="row.status ?? 'none'"
      >
        <template #leading><MaterialSymbol class="m3-icon" :icon="row.icon" /></template>
      </ListItem>
    </List>
    <p v-if="!devices" class="settings-block__hint" data-devices-unavailable>{{ t("shell.devices.unavailable") }}</p>
  </div>
</template>
