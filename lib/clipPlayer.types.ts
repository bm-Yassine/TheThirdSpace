/** How long an activity's song plays for, which is how long it has the screen. */
export const CLIP_SECONDS = 6;
export const FADE_SECONDS = 0.45;

export type Clip = {
  uri: string;
  /** Seconds into the song. */
  start: number;
};

/**
 * Plays one moment of a song: fades in, plays six seconds, fades out, and goes
 * round again for as long as it is left on.
 */
export type ClipPlayer = {
  /**
   * Call from inside a tap. Browsers only let a page make a sound once someone
   * has touched it, and iOS holds that against each audio element separately.
   */
  unlock: () => void;
  play: (clip: Clip) => void;
  /** Fetch what comes next, so it starts on time. */
  preload: (clip: Clip) => void;
  stop: () => void;
  dispose: () => void;
  /** Seconds into the moment, for drawing where it is. */
  position: () => number;
};
