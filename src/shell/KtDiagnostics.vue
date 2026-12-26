<script setup lang="ts">
/**
 * Key-transparency counters of the core, folded away for advanced users
 * and support. Counters only: no key, no label, no content.
 */
import { ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Button from "@/ui/m3/Button.vue";
import { refresh } from "@/ui/icons/symbols";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import type { KtCounts } from "@/qxp2/protocol";
import { errorText } from "@/shell/errors";

const { t } = useI18n();

/** Display order: own entries, contacts' entries, key changes, devices. */
const COUNTERS = [
  "logged",
  "logFailures",
  "withheld",
  "conflicts",
  "proven",
  "peerAbsent",
  "peerAhead",
  "mismatches",
  "staleEpochs",
  "rotations",
  "rotationsLost",
  "peerRotations",
  "devicesLogged",
  "devicesUnknown"
] as const satisfies readonly (keyof KtCounts)[];

const counts = ref<KtCounts | null>(null);
const loaded = ref(false);
const error = ref("");

async function load(): Promise<void> {
  error.value = "";
  try {
    counts.value = (await session.diagnostics()).core?.kt ?? null;
    loaded.value = true;
  } catch (err) {
    error.value = errorText(t, errorCode(err));
  }
}

function toggled(event: Event): void {
  if (event.target instanceof HTMLDetailsElement && event.target.open) void load();
}
</script>

<template>
  <div class="settings-block" data-kt-diagnostics>
    <h3 class="settings-block__label">{{ t("shell.kt.title") }}</h3>
    <p class="settings-block__hint">{{ t("shell.kt.hint") }}</p>
    <details class="settings-block" @toggle="toggled">
      <summary>{{ t("shell.kt.show") }}</summary>
      <dl v-if="counts" class="settings-block__facts" data-kt-counts>
        <template v-for="name in COUNTERS" :key="name">
          <dt>{{ t(`shell.kt.counts.${name}`) }}</dt>
          <dd :data-kt-count="name">{{ counts[name] }}</dd>
        </template>
      </dl>
      <p v-else-if="loaded" class="settings-block__hint">{{ t("shell.kt.unavailable") }}</p>
      <Button class="settings-block__start" variant="text" :icon="refresh" @click="load">{{ t("shell.kt.refresh") }}</Button>
      <p v-if="error" class="settings-block__error" role="alert">{{ error }}</p>
    </details>
  </div>
</template>
