<script setup lang="ts">
/**
 * People of a call: the waiting room first (admit, deny, admit all) for a
 * host, then who is in the call with their verification; a host can mute
 * everyone or remove someone (call::host, adapter in hostControls.ts).
 */
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import List from "@/ui/m3/List.vue";
import ListItem from "@/ui/m3/ListItem.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import { check, close, keep, micOff, personRemove } from "@/ui/icons/symbols";
import type { CallPerson, HostAction, HostView, CallTrust } from "./types";

defineProps<{ people: readonly CallPerson[]; host: HostView; pinned?: string | null }>();
const emit = defineEmits<{ host: [action: HostAction]; pin: [id: string | null] }>();
const { t } = useI18n();
const trustText = (trust: CallTrust): string => t(`call.trust.${trust}`);
</script>

<template>
  <div class="call-people settings-block" data-call-people>
    <template v-if="host.host && host.waiting.length">
      <div class="call-people__head">
        <h3 class="settings-block__label">{{ t("call.host.waiting", { count: String(host.waiting.length) }) }}</h3>
        <Button variant="text" data-call-admit-all @click="emit('host', { kind: 'admitAll' })">{{ t("call.host.admitAll") }}</Button>
      </div>
      <List segmented :label="t('call.host.waiting', { count: String(host.waiting.length) })">
        <ListItem v-for="w in host.waiting" :key="w.id" :headline="w.name" :supporting="trustText(w.trust)" :data-call-waiting="w.id">
          <template #leading><Avatar :name="w.name" :accent="w.accent" size="sm" /></template>
          <template #trailing>
            <IconButton :icon="close" :label="t('call.host.deny', { name: w.name })" variant="tonal" size="xs" @click="emit('host', { kind: 'deny', id: w.id })" />
            <IconButton :icon="check" :label="t('call.host.admit', { name: w.name })" variant="filled" size="xs" @click="emit('host', { kind: 'admit', id: w.id })" />
          </template>
        </ListItem>
      </List>
    </template>
    <h3 class="settings-block__label">{{ t("call.people.inCall", { count: String(people.length) }) }}</h3>
    <List segmented :label="t('call.people.inCall', { count: String(people.length) })">
      <ListItem v-for="p in people" :key="p.id" :headline="p.name" :supporting="trustText(p.trust)">
        <template #leading><Avatar :name="p.name" :accent="p.accent" size="sm" /></template>
        <template #trailing>
          <MaterialSymbol v-if="p.muted" class="m3-icon" :icon="micOff" :label="t('call.peer.muted', { name: p.name })" />
          <IconButton
            v-if="people.length > 1"
            :icon="keep"
            :label="t(pinned === p.id ? 'call.pin.off' : 'call.pin.on', { name: p.name })"
            variant="standard"
            size="xs"
            toggle
            :selected="pinned === p.id"
            :data-call-pin="p.id"
            @click="emit('pin', pinned === p.id ? null : p.id)"
          />
          <IconButton v-if="host.host" :icon="personRemove" :label="t('call.host.remove', { name: p.name })" variant="standard" size="xs" @click="emit('host', { kind: 'remove', id: p.id })" />
        </template>
      </ListItem>
    </List>
    <Button v-if="host.host" class="settings-block__start" variant="outlined" :icon="micOff" data-call-mute-all @click="emit('host', { kind: 'muteAll' })">{{ t("call.host.muteAll") }}</Button>
  </div>
</template>

<style>
@layer components {
  .call-people__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
}
</style>
