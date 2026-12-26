<script setup lang="ts">
/**
 * Server admin (proto admin.html): Overview,
 * Registration and invites, Badges, Reports, Audit log. Totals and
 * settings only: there is no user list and nothing here links a user.
 * `view` is null while this client reads nothing from the admin API.
 * Account badges are granted and revoked here only, once the
 * operator gave the admin listener's address and the operator key.
 */
import { computed, ref } from "vue";
import { numberFormat } from "@/utils/intl";
import { useI18n } from "@/composables/useI18n";
import BadgeIcon from "@/ui/BadgeIcon.vue";
import Button from "@/ui/m3/Button.vue";
import Card from "@/ui/m3/Card.vue";
import Chip from "@/ui/m3/Chip.vue";
import ChoiceGroup from "@/ui/m3/ChoiceGroup.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check, lock, visibilityOff, warning } from "@/ui/icons/symbols";
import { badgeLabel } from "@/config/badges";
import { errorCode } from "@/qxp2/client";
import { errorText } from "@/shell/errors";
import TextField from "@/ui/m3/TextField.vue";
import AdminBadgesSheet from "./AdminBadgesSheet.vue";
import type { AdminAction, AdminView, RegistrationMode } from "@/qxp2/admin";
import { adminCatalogue, adminConnect } from "@/qxp2/store/admin";
import { ADMIN_TABS as TABS, type AdminTab as Tab } from "./types";

const props = withDefaults(defineProps<{ view: AdminView | null; tab?: Tab }>(), { tab: "overview" });
const emit = defineEmits<{ action: [action: AdminAction] }>();
const { t, locale } = useI18n();

const tab = ref<Tab>(props.tab);

const number = computed(() => numberFormat(locale.value));
const bytes = computed(() => numberFormat(locale.value, { style: "unit", unit: "gigabyte", maximumFractionDigits: 1 }));
const modes = computed(() => (["open", "invite", "closed"] as const).map((value) => ({ value, label: t(`admin.mode.${value}`) })));
const o = computed(() => props.view?.overview ?? null);
const peak = computed(() => Math.max(1, ...(o.value?.connectionsSeries ?? [])));
const live = computed(() => (o.value ? o.value.connections.feed + o.value.connections.requests + o.value.connections.calls : 0));
const openReports = computed(() => props.view?.reports.filter((r) => r.state !== "resolved").length ?? 0);
const health = computed(() => {
  const h = o.value?.health;
  if (!h) return [];
  return [
    { id: "feed", ok: h.feed, text: t("admin.health.feed") },
    { id: "witnesses", ok: h.witnesses.cosigned === h.witnesses.total, text: t("admin.health.witnesses", { n: String(h.witnesses.cosigned), total: String(h.witnesses.total) }) },
    { id: "auth", ok: h.authRefusals === 0, text: t("admin.health.auth", { n: String(h.authRefusals) }) },
    { id: "maintenance", ok: !h.maintenance, text: t(h.maintenance ? "admin.health.maintenanceOn" : "admin.health.maintenanceOff") },
  ];
});
/** The admin listener's default address (reached through SSH port forwarding). */
const url = ref("http://127.0.0.1:8092");
const key = ref("");
const connecting = ref(false);
const connectError = ref("");
const sheetOpen = ref(false);
async function connect(): Promise<void> {
  connecting.value = true;
  connectError.value = "";
  try {
    await adminConnect(url.value.trim(), key.value.trim());
    key.value = "";
  } catch (err) {
    connectError.value = errorText(t, errorCode(err));
  } finally {
    connecting.value = false;
  }
}
const age = (hours: number): string => (hours === 0 ? t("admin.reports.thisHour") : t("admin.reports.hoursAgo", { n: String(hours) }));
</script>

<template>
  <div class="settings-pane__body is-wide" data-admin-page>
    <div class="settings-pane__head">
      <h2 class="settings-pane__title">{{ t("admin.title") }}</h2>
    </div>
    <div class="settings-block__pair" role="group" :aria-label="t('admin.title')">
      <Chip v-for="id in TABS" :key="id" kind="filter" :selected="tab === id" :data-admin-tab="id" @update:selected="tab = id">
        {{ t(`admin.tab.${id}`) }}<template v-if="id === 'reports' && openReports"> · {{ openReports }}</template>
      </Chip>
    </div>

    <form v-if="!adminCatalogue && !view" class="settings-block" data-admin-connect @submit.prevent="connect">
      <p class="settings-block__hint">{{ t("admin.connect.hint") }}</p>
      <TextField v-model="url" type="url" name="adminUrl" :label="t('admin.connect.url')" :counter="false" autocomplete="off" />
      <TextField v-model="key" type="password" name="adminKey" :label="t('admin.connect.key')" :supporting="t('admin.connect.keyHint')" :counter="false" autocomplete="off" />
      <p v-if="connectError" class="settings-block__error" role="alert">{{ connectError }}</p>
      <div class="settings-block__pair">
        <Button variant="filled" type="submit" :disabled="connecting || !key.trim() || !url.trim()" data-admin-connect-submit>{{ t("admin.connect.submit") }}</Button>
      </div>
    </form>
    <template v-if="adminCatalogue && tab === 'badges'">
      <List segmented in-pane :label="t('admin.accountBadges.title')">
        <ListItem :headline="t('admin.accountBadges.title')" :supporting="t('admin.accountBadges.hint')">
          <template #trailing><Button variant="tonal" size="xs" data-admin-account-badges-open @click="sheetOpen = true">{{ t("admin.accountBadges.open") }}</Button></template>
        </ListItem>
      </List>
      <List segmented in-pane :label="t('admin.tab.badges')">
        <ListItem v-for="b in adminCatalogue" :key="b" :headline="badgeLabel(t, b)" :data-admin-catalogue="b">
          <template #leading><BadgeIcon :badge="b" /></template>
        </ListItem>
      </List>
      <AdminBadgesSheet :open="sheetOpen" :catalogue="adminCatalogue" @close="sheetOpen = false" />
    </template>
    <p v-else-if="!view && adminCatalogue" class="settings-block__hint" role="status" data-admin-unavailable>{{ t("admin.unavailable") }}</p>
    <template v-else-if="view && o">
      <template v-if="tab === 'overview'">
        <div class="admin__stats">
          <Card class="admin__stat" data-admin-stat="accounts"><span>{{ t("admin.stat.accounts") }}</span><strong>{{ number.format(o.accounts) }}</strong><small>{{ t(`admin.mode.${o.registration}`) }}</small></Card>
          <Card class="admin__stat"><span>{{ t("admin.stat.live") }}</span><strong>{{ number.format(live) }}</strong><small>{{ t("admin.stat.liveDetail", { feed: String(o.connections.feed), requests: String(o.connections.requests), calls: String(o.connections.calls) }) }}</small></Card>
          <Card class="admin__stat"><span>{{ t("admin.stat.deposits") }}</span><strong>{{ typeof o.depositsLastMinute === "number" ? number.format(o.depositsLastMinute) : o.depositsLastMinute }}</strong><small>{{ t("admin.stat.refused", { n: String(o.refusedLastHour) }) }}</small></Card>
          <Card class="admin__stat"><span>{{ t("admin.stat.storage") }}</span><strong>{{ bytes.format(o.dbBytes / 1e9) }}</strong><small>{{ t("admin.stat.objects", { n: number.format(o.objects) }) }}</small></Card>
        </div>
        <Card class="settings-block" :aria-label="t('admin.chart')">
          <h3 class="settings-block__label">{{ t("admin.chart") }}</h3>
          <div class="admin__bars" role="img" :aria-label="t('admin.chartText', { now: String(live), peak: String(peak) })">
            <span v-for="(v, i) in o.connectionsSeries" :key="i" :class="{ 'is-now': i === o.connectionsSeries.length - 1 }" :style="{ blockSize: `${(v / peak) * 100}%` }"></span>
          </div>
        </Card>
        <List segmented in-pane :label="t('admin.health.title')">
          <ListItem v-for="h in health" :key="h.id" :headline="t(`admin.health.${h.id}Title`)" :supporting="h.text" :icon="h.ok ? check : warning" :tone="h.ok ? 'success' : 'warning'" />
        </List>
      </template>

      <template v-else-if="tab === 'access'">
        <span class="settings-block__label">{{ t("admin.access.mode") }}</span>
        <ChoiceGroup :model-value="o.registration" :options="modes" :label="t('admin.access.mode')" @update:model-value="(mode: RegistrationMode) => emit('action', { kind: 'registration', mode })" />
        <List segmented in-pane :label="t('admin.access.invites')">
          <ListItem :headline="t('admin.access.invites')" :supporting="t('admin.access.outstanding', { n: String(o.invitesOutstanding) })" />
        </List>
        <div class="settings-block__pair">
          <Button variant="tonal" @click="emit('action', { kind: 'invites', count: 10 })">{{ t("admin.access.issue", { n: "10" }) }}</Button>
          <Button variant="text" :disabled="o.invitesOutstanding === 0" @click="emit('action', { kind: 'revokeInvites' })">{{ t("admin.access.revoke") }}</Button>
        </div>
        <p class="settings-block__hint">{{ t("admin.access.inviteHint") }}</p>
      </template>

      <List v-else-if="tab === 'badges'" segmented in-pane :label="t('admin.tab.badges')">
        <ListItem v-for="b in view.badges" :key="b.id" :headline="badgeLabel(t, b.id)" :supporting="t(`admin.badges.${b.family}`) + (b.paid ? ` · ${t('admin.badges.paid')}` : '')" :trailing-text="b.reserved ? t('admin.badges.reserved') : ''">
          <template #leading><BadgeIcon :badge="b.id" /></template>
        </ListItem>
      </List>

      <template v-else-if="tab === 'reports'">
        <p class="settings-block__hint">{{ t("admin.reports.hint") }}</p>
        <List segmented in-pane :label="t('admin.tab.reports')">
          <ListItem v-for="r in view.reports" :key="r.id" :overline="`#${r.id} · ${age(r.ageHours)}`" :headline="t(`admin.reports.category.${r.category}`)" :supporting="t(`admin.reports.state.${r.mine ? 'mine' : r.state}`)" :data-admin-report="r.id">
            <template #trailing>
              <Button v-if="r.state === 'open'" variant="tonal" size="xs" @click="emit('action', { kind: 'report', id: r.id, to: 'assign' })">{{ t("admin.reports.assign") }}</Button>
              <Button v-else-if="r.state === 'assigned'" variant="tonal" size="xs" @click="emit('action', { kind: 'report', id: r.id, to: 'resolve' })">{{ t("admin.reports.resolve") }}</Button>
              <Button v-else variant="text" size="xs" @click="emit('action', { kind: 'report', id: r.id, to: 'reopen' })">{{ t("admin.reports.reopen") }}</Button>
            </template>
          </ListItem>
        </List>
      </template>

      <template v-else>
        <p class="settings-block__hint admin__chain"><MaterialSymbol class="m3-icon" :icon="lock" />{{ t(view.auditChained ? "admin.audit.chained" : "admin.audit.broken") }}</p>
        <List segmented in-pane :label="t('admin.tab.audit')">
          <ListItem v-for="e in view.audit" :key="e.seq" :headline="t(`admin.audit.action.${e.action}`, { key: e.key === 'you' ? t('admin.audit.you') : e.key, detail: e.detail })" :supporting="e.hour" />
        </List>
      </template>

      <p class="settings-block__hint admin__chain"><MaterialSymbol class="m3-icon" :icon="visibilityOff" />{{ t("admin.never") }}</p>
    </template>
  </div>
</template>

<style>
@layer components {
  /* Two columns even on a phone (390 px): 9rem fits twice with the gap. */
  .admin__stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: var(--s-12);
  }

  .admin__stat strong {
    display: block;
    font-size: var(--t-display-small-size);
    line-height: var(--t-display-small-line-height);
  }

  .admin__stat small {
    color: var(--c-on-surface-variant);
  }

  .admin__bars {
    display: flex;
    align-items: flex-end;
    gap: var(--s-4);
    block-size: 10rem;
  }

  .admin__bars > span {
    flex: 1;
    background-color: var(--c-primary-container);
  }

  .admin__bars > .is-now {
    background-color: var(--c-primary);
  }

  .admin__chain {
    display: flex;
    align-items: flex-start;
    gap: var(--s-8);
  }
}
</style>
