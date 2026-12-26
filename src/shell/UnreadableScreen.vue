<script setup lang="ts">
/**
 * The current account cannot be opened: its saved data is damaged, or a
 * newer version wrote it. Its key and its data stay on this device until the
 * person erases them; here they choose what to do.
 */
import { nextTick, ref, useTemplateRef } from "vue";
import { useI18n } from "@/composables/useI18n";
import { session } from "@/qxp2/store/session";
import { errorCode } from "@/qxp2/client";
import type { ReadableMessage, Unreadable } from "@/qxp2/protocol";
import { errorText } from "@/shell/errors";
import ArrivalPage from "@/shell/arrival/ArrivalPage.vue";
import OtherAccounts from "@/shell/arrival/OtherAccounts.vue";
import { downloadText } from "@/shell/arrival/arrival";
import Button from "@/ui/m3/Button.vue";

const props = defineProps<{ why: Unreadable }>();
const { t } = useI18n();
const busy = ref(false);
const erasing = ref(false);
const failure = ref("");
const done = ref("");
const choices = useTemplateRef<HTMLElement>("choices");

/** The buttons change under the finger: the focus follows, on the one that erases nothing. */
async function ask(on: boolean): Promise<void> {
  erasing.value = on;
  await nextTick();
  choices.value?.querySelector<HTMLElement>(on ? "button" : "[data-erase]")?.focus();
}

async function act(task: () => Promise<unknown>): Promise<void> {
  busy.value = true;
  failure.value = "";
  done.value = "";
  try {
    await task();
  } catch (err) {
    failure.value = errorText(t, errorCode(err));
  } finally {
    busy.value = false;
  }
}

/**
 * Plain text: what is left out, then one conversation after the other; the
 * names were in what cannot be read. Only a message starts at the margin:
 * the further lines of a text are set in, so no text passes for a message.
 */
function asText(messages: readonly ReadableMessage[]): string {
  const lines: string[] = [t("shell.unreadable.leftOut")];
  let last = "";
  for (const m of messages) {
    if (m.conversation !== last) lines.push("", t("shell.unreadable.conversation", { id: m.conversation }), "");
    last = m.conversation;
    lines.push(`[${new Date(m.sentAtMs).toISOString()}] ${m.fromMe ? t("shell.unreadable.me") : t("shell.unreadable.contact")}: ${m.text.replace(/\r\n|[\n\r\v\f\u0085\u2028\u2029]/g, "\n    ")}`);
  }
  return `${lines.join("\n").trim()}\n`;
}

const exportReadable = () =>
  act(async () => {
    const messages = await session.vault.readable();
    if (!messages.length) {
      done.value = t("shell.unreadable.nothing");
      return;
    }
    downloadText("qxchat-messages.txt", asText(messages));
    done.value = t("shell.unreadable.exported", { count: String(messages.length) });
  });

const reload = () => window.location.reload();
const restore = () => act(() => session.accounts.restore());
const erase = () => act(() => session.logout());
</script>

<template>
  <ArrivalPage
    :title="t(`shell.unreadable.${props.why}`)"
    title-id="unreadable-title"
    kind="stacked"
    :status="failure || done"
    :tone="failure ? 'no' : done ? 'ok' : ''"
    data-unreadable
  >
    <p class="unreadable__body">{{ t(`shell.unreadable.${props.why}Body`) }}</p>
    <template #foot>
      <div v-if="erasing" ref="choices" class="unreadable" role="alertdialog" aria-labelledby="unreadable-title" aria-describedby="unreadable-erase">
        <p id="unreadable-erase" class="arrival__line is-error unreadable__wide">{{ t("shell.unreadable.eraseConfirm") }}</p>
        <Button size="m" variant="tonal" :disabled="busy" @click="ask(false)">{{ t("shell.unreadable.cancel") }}</Button>
        <Button size="m" variant="danger" :disabled="busy" data-erase-yes @click="erase">{{ t("shell.unreadable.eraseYes") }}</Button>
      </div>
      <div v-else ref="choices" class="unreadable">
        <Button size="m" :disabled="busy" @click="reload">{{ t("shell.unreadable.retry") }}</Button>
        <!-- Nothing is known to be wrong with the account: only another try is offered. -->
        <template v-if="props.why !== 'storage'">
          <!-- A newer version opens this account again: starting over is no equal choice. -->
          <Button size="m" :variant="props.why === 'newer' ? 'text' : 'tonal'" :disabled="busy" data-restore @click="restore">{{ t("shell.unreadable.restore") }}</Button>
          <Button size="m" variant="tonal" :disabled="busy" aria-describedby="unreadable-export" data-export @click="exportReadable">{{ t("shell.unreadable.export") }}</Button>
          <Button size="m" class="arrival__danger" variant="text" :disabled="busy" data-erase @click="ask(true)">{{ t("shell.unreadable.erase") }}</Button>
          <p id="unreadable-export" class="arrival__line unreadable__wide">{{ t("shell.unreadable.exportHint") }}</p>
        </template>
      </div>
    </template>
    <template #more><OtherAccounts allow-add /></template>
  </ArrivalPage>
</template>

<style>
@layer components {
  .unreadable {
    display: grid;
    flex: 1 1 100%;
    gap: var(--s-8);
  }

  .unreadable p {
    margin: 0;
  }

  .unreadable__body {
    color: var(--c-on-surface-variant);
    font-size: var(--t-title-medium-size);
    line-height: var(--t-title-medium-line-height);
  }

  @media (min-width: 840px) {
    .unreadable {
      grid-template-columns: 1fr 1fr;
    }

    .unreadable__wide {
      grid-column: 1 / -1;
    }

    .unreadable__body {
      font-size: var(--t-title-large-size);
      line-height: var(--t-title-large-line-height);
    }
  }
}
</style>
