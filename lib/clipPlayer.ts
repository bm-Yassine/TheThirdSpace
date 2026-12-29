import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { CLIP_SECONDS, FADE_SECONDS, type Clip, type ClipPlayer } from './clipPlayer.types';

export { CLIP_SECONDS, type Clip, type ClipPlayer } from './clipPlayer.types';

/** Plays six seconds of a song, on a phone. See ./clipPlayer.types. */
export const createClipPlayer = (): ClipPlayer => {
  let player: AudioPlayer | null = null;
  let clip: Clip | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  // Keep playing when the ringer switch is silent: the sound is the point of
  // the feed, not an incidental effect.
  setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => undefined);

  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
    player?.remove();
    player = null;
    clip = null;
  };

  return {
    unlock: () => undefined,
    preload: () => undefined,
    stop,
    dispose: stop,
    position: () => (player && clip ? Math.max(0, player.currentTime - clip.start) : 0),
    play: (next) => {
      if (clip?.uri === next.uri && clip.start === next.start && player) return;
      stop();
      try {
        clip = next;
        player = createAudioPlayer({ uri: next.uri });
        player.volume = 0;
        player.seekTo(next.start).catch(() => undefined);
        player.play();
      } catch {
        stop();
        return;
      }
      timer = setInterval(() => {
        if (!player || !clip) return;
        const at = player.currentTime - clip.start;
        if (at >= CLIP_SECONDS) {
          player.seekTo(clip.start).catch(() => undefined);
          return;
        }
        player.volume = Math.max(0, Math.min(1, at / FADE_SECONDS, (CLIP_SECONDS - at) / FADE_SECONDS));
      }, 80);
    },
  };
};
