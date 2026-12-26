<script setup lang="ts">
/**
 * Shows a ProfileCard in a bottom sheet at every width: over the
 * content pane on a wide window, half height first, pulled up to full. The
 * card's banner spans the sheet. Escape, the scrim or the gesture close it.
 */
import { shallowRef, watch } from "vue";
import Sheet from "@/ui/m3/Sheet.vue";
import ProfileCard from "@/features/profile/ProfileCard.vue";
import type { ProfileView } from "@/features/profile/types";

const props = withDefaults(defineProps<{ profile: ProfileView | null; calls?: boolean; self?: boolean }>(), { calls: false, self: false });
const emit = defineEmits<{ close: []; message: []; call: []; video: []; safety: []; addBot: [] }>();
/** The last profile shown: the card keeps it while its sheet slides out. */
const shown = shallowRef(props.profile);
watch(() => props.profile, (profile) => {
  if (profile) shown.value = profile;
});
</script>

<template>
  <Sheet :open="profile !== null" :title="shown?.displayName ?? ''" detent="half" bare-head @close="emit('close')">
    <ProfileCard v-if="shown" :profile="shown" :calls="props.calls" :self="props.self" @message="emit('message')" @call="emit('call')" @video="emit('video')" @safety="emit('safety')" @add-bot="emit('addBot')" />
  </Sheet>
</template>
