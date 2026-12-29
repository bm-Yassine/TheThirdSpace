/** How long a song is and what it looks like. See ./songShape.web. */
export type SongShape = { seconds: number; shape?: string };

/**
 * On a phone the length is not known until it plays, and there is no decoder
 * to draw it with, so the strip covers the first three minutes and is even.
 */
export const readSong = async (_uri: string): Promise<SongShape> => ({ seconds: 180 });
