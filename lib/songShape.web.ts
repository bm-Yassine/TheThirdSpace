import type { SongShape } from './songShape';

const BARS = 60;

/**
 * Listens to a song the host picked from their own files, without playing it:
 * its length, and how loud it is along the way, as one digit per bar. The same
 * description the library's songs come with.
 */
export const readSong = async (uri: string): Promise<SongShape> => {
  const context = new AudioContext();
  try {
    const bytes = await (await fetch(uri)).arrayBuffer();
    const audio = await context.decodeAudioData(bytes);
    const samples = audio.getChannelData(0);
    const width = Math.floor(samples.length / BARS);
    const bars = Array.from({ length: BARS }, (_, bar) => {
      let sum = 0;
      for (let i = bar * width; i < (bar + 1) * width; i += 16) sum += samples[i] * samples[i];
      return Math.sqrt(sum / (width / 16));
    });
    const [low, high] = [Math.min(...bars), Math.max(...bars)];
    return {
      seconds: audio.duration,
      shape: bars.map((value) => 1 + Math.round(((value - low) / (high - low || 1)) * 8)).join(''),
    };
  } finally {
    context.close();
  }
};
