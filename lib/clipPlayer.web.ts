import { CLIP_SECONDS, FADE_SECONDS, type Clip, type ClipPlayer } from './clipPlayer.types';

export { CLIP_SECONDS, type Clip, type ClipPlayer } from './clipPlayer.types';

/**
 * Plays six seconds of a song, in a browser. See ./clipPlayer.types.
 *
 * Two audio elements take turns: one plays while the other loads what is next,
 * and they cross over when the activity changes. They are the same two for the
 * life of the player because iOS only lets an element play if that very
 * element was first played from a tap — a new one per song would be silent.
 */

/** The shortest valid sound there is, to play during the first tap. */
const SILENCE =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

/** This site's own files are asked of whichever deployment is being looked at. */
const local = (uri: string) => uri.replace(/^https:\/\/thethirdspaceapp\.com(?=\/music\/)/, '');

type Deck = { audio: HTMLAudioElement; clip: Clip | null; gain: number };

export const createClipPlayer = (): ClipPlayer => {
  const makeDeck = (): Deck => {
    const audio = new Audio();
    audio.preload = 'auto';
    return { audio, clip: null, gain: 0 };
  };
  const decks: [Deck, Deck] = [makeDeck(), makeDeck()];
  let active = 0;
  let playing = false;
  let frame = 0;
  let last = 0;

  const same = (a: Clip | null, b: Clip) => a?.uri === b.uri && a.start === b.start;

  const load = (deck: Deck, clip: Clip) => {
    if (same(deck.clip, clip)) return;
    if (deck.clip?.uri !== clip.uri) deck.audio.src = local(clip.uri);
    deck.clip = clip;
    // Before the file has said how long it is, a seek is remembered and
    // carried out as soon as it can be.
    deck.audio.currentTime = clip.start;
  };

  const tick = (now: number) => {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;

    decks.forEach((deck, index) => {
      const on = playing && index === active && !!deck.clip;
      const at = deck.clip ? deck.audio.currentTime - deck.clip.start : 0;
      if (on && at >= CLIP_SECONDS) deck.audio.currentTime = deck.clip!.start;

      const ending = Math.min(1, Math.max(0, (CLIP_SECONDS - at) / FADE_SECONDS));
      const target = on ? ending : 0;
      const step = elapsed / FADE_SECONDS;
      deck.gain = target > deck.gain ? Math.min(target, deck.gain + step) : Math.max(target, deck.gain - step);
      deck.audio.volume = deck.gain;
      if (!on && deck.gain === 0 && !deck.audio.paused) deck.audio.pause();
    });

    const quiet = !playing && decks.every((deck) => deck.audio.paused);
    frame = quiet ? 0 : requestAnimationFrame(tick);
  };

  const run = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  return {
    unlock: () => {
      for (const { audio, clip } of decks) {
        if (!clip) audio.src = SILENCE;
        audio.volume = 0;
        audio.play().then(() => !playing && audio.pause()).catch(() => undefined);
      }
    },
    preload: (clip) => {
      const spare = decks[1 - active];
      // Not while it is still fading out of the last song.
      if (spare.gain === 0 && !same(decks[active].clip, clip)) load(spare, clip);
    },
    play: (clip) => {
      if (!same(decks[active].clip, clip)) {
        active = 1 - active;
        load(decks[active], clip);
      }
      const { audio } = decks[active];
      if (!playing || audio.paused) audio.currentTime = clip.start;
      playing = true;
      // Refused until someone has touched the page; the sound button does.
      audio.play().catch(() => undefined);
      run();
    },
    stop: () => {
      playing = false;
      run();
    },
    dispose: () => {
      playing = false;
      cancelAnimationFrame(frame);
      frame = 0;
      for (const { audio } of decks) {
        audio.pause();
        audio.removeAttribute('src');
      }
    },
    position: () => {
      const { clip, audio } = decks[active];
      return clip ? Math.max(0, Math.min(CLIP_SECONDS, audio.currentTime - clip.start)) : 0;
    },
  };
};
