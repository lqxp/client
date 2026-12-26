/**
 * Whether a stream's audio is above the speaking threshold, read locally
 * from decoded samples (nothing is sent: the SDP keeps the audio level
 * extension off).
 */
import { onBeforeUnmount, ref, watch, type Ref } from "vue";
import { pageVisible } from "@/composables/useNow";
import { nextSpeaking, rms } from "./callView";

/** How often the level is read. */
const SAMPLE_MS = 120;

export function useSpeaking(stream: Ref<MediaStream | null>, enabled: Ref<boolean>): Ref<boolean> {
  const speaking = ref(false);
  let context: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  function stop(): void {
    if (timer !== null) clearInterval(timer);
    timer = null;
    void context?.close();
    context = null;
    speaking.value = false;
  }

  function start(s: MediaStream): void {
    if (s.getAudioTracks().length === 0 || typeof AudioContext === "undefined") return;
    context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(s).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      speaking.value = nextSpeaking(speaking.value, rms(samples));
    }, SAMPLE_MS);
  }

  // A hidden tab shows no ring: no sampling either.
  watch(
    [stream, enabled, pageVisible],
    ([s, on, shown]) => {
      stop();
      if (s && on && shown) start(s);
    },
    { immediate: true }
  );
  onBeforeUnmount(stop);
  return speaking;
}
