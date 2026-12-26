<script setup lang="ts">
/**
 * The People place: everyone this device can write to, by name, and a way to
 * add someone. A row opens the page of the person (CallerPage.vue).
 */
import { computed, ref } from "vue";
import { useI18n } from "@/composables/useI18n";
import Avatar from "@/ui/Avatar.vue";
import MaterialSymbol from "@/ui/icons/MaterialSymbol.vue";
import Button from "@/ui/m3/Button.vue";
import IconButton from "@/ui/m3/IconButton.vue";
import { people, personAdd, search as searchSymbol, verifiedUser, warning } from "@/ui/icons/symbols";
import { chatTint } from "@/ui/chatTint";
import type { ConversationSummary } from "@/features/chat/types";
import { friendsOf } from "./friends";
import "@/features/callhist/callLog.css";

const props = withDefaults(defineProps<{ rows: readonly ConversationSummary[]; active?: string | null; loading?: boolean }>(), { active: null, loading: false });
const emit = defineEmits<{ open: [id: string]; add: [] }>();
const { t, locale } = useI18n();
const query = ref("");
const everyone = computed(() => friendsOf(props.rows, "", locale.value));
const shown = computed(() => friendsOf(props.rows, query.value, locale.value));
</script>

<template>
  <div class="call-log" :class="{ 'is-empty': !everyone.length }" data-people>
    <header class="call-log__head">
      <h1 class="call-log__title">{{ t("shell.nav.people") }}</h1>
      <IconButton v-if="everyone.length" :icon="personAdd" :label="t('shell.add.title')" data-people-add @click="emit('add')" />
    </header>
    <template v-if="everyone.length">
      <div class="chat-list__search">
        <label class="chat-list__field">
          <MaterialSymbol class="m3-icon" :icon="searchSymbol" />
          <input v-model="query" type="search" name="people-search" :placeholder="t('chatList.searchShort')" :aria-label="t('people.search')" autocomplete="off" @keydown.esc.stop.prevent="query = ''" />
        </label>
      </div>
      <div class="call-log__scroll">
        <p v-if="!shown.length" class="chat-list__none" role="status">{{ t("people.none") }}</p>
        <section v-else :aria-label="t('people.friends')">
          <h2 class="call-log__day">{{ t("people.friends") }}</h2>
          <ul class="call-log__rows">
            <li v-for="c in shown" :key="c.id" class="call-log__row" :class="{ 'is-active': c.id === active }" :data-sheet="c.id === active ? 'chat' : undefined" :style="c.id === active ? chatTint(c.avatarSrc, c.accent) : undefined">
              <button type="button" class="call-log__open is-single m3-interactive m3-ring-in" :aria-current="c.id === active || undefined" data-person @click="emit('open', c.id)">
                <span class="m3-state motion-state" aria-hidden="true"></span>
                <Avatar class="call-log__face" :name="c.title || '?'" :src="c.avatarSrc" :accent="c.accent" />
                <span class="call-log__name is-marked">
                  <span>{{ c.title || t("qxp2.unnamed") }}</span>
                  <MaterialSymbol v-if="c.keyChanged || c.checkFailed" small class="m3-icon" :icon="warning" :label="t(c.checkFailed ? 'conversation.checkFailed' : 'conversation.keyChanged')" />
                  <template v-else-if="c.verified"><MaterialSymbol small class="m3-icon" :icon="verifiedUser" /><span class="m3-visually-hidden">{{ t("qxp2.verified") }}</span></template>
                </span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </template>
    <div v-else-if="!loading" class="call-log__none">
      <MaterialSymbol class="m3-icon" :icon="people" />
      <h2>{{ t("shell.nav.peopleEmpty") }}</h2>
      <Button variant="main" size="m" :icon="personAdd" data-people-add @click="emit('add')">{{ t("shell.add.title") }}</Button>
    </div>
  </div>
</template>
