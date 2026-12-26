<script setup lang="ts">
/**
 * Our own pile with every block, moved, removed and put back: what the page
 * will do once the core keeps an order, link names and a voice hello.
 */
import { computed, ref } from "vue";
import LinkField from "@/features/profile/LinkField.vue";
import ProfilePile from "@/features/profile/ProfilePile.vue";
import type { BlockId, ProfileBlocks } from "@/features/profile/blocks";
import "@/features/profile/profileTalk.css";

const props = defineProps<{ blocks: ProfileBlocks }>();
const order = ref<readonly BlockId[] | undefined>(props.blocks.order);
const links = ref(props.blocks.links.map((link) => ({ ...link })));
const voice = ref(props.blocks.voice);
const shown = computed<ProfileBlocks>(() => ({ ...props.blocks, links: links.value, ...(voice.value ? { voice: voice.value } : {}), ...(order.value ? { order: order.value } : {}) }));

/** No microphone here: ask the browser, and say so when it refuses. */
async function act(action: "record" | "stop" | "play" | "pause"): Promise<void> {
  const v = voice.value;
  if (!v) return;
  if (action === "record") {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      voice.value = { ...v, state: "recording", refused: false };
    } catch {
      voice.value = { ...v, refused: true };
    }
  } else voice.value = { ...v, state: action === "play" ? "playing" : "ready" };
}
</script>

<template>
  <div class="profile-pile-mock pf" :style="{ '--_accent': '#e3a72f' }">
    <ProfilePile :blocks="shown" own arrange :keep="['links']" colour="#e3a72f" @order="order = $event" @voice="act">
      <template #links>
        <LinkField v-for="(link, i) in links" :key="i" class="pf__row" :url="link.url" :name="link.label" :index="i + 1" @url="link.url = $event" @name="link.label = $event" @remove="links.splice(i, 1)" />
      </template>
    </ProfilePile>
  </div>
</template>

<style>
@layer components {
  .profile-pile-mock {
    overflow-y: auto;
    block-size: 100dvh;
  }
}
</style>
