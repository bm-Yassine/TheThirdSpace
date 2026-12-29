import clips from './musicClips.json';
import type { LibraryTrack } from './musicLicence';

/**
 * The built-in music library.
 *
 * Every entry was selected mechanically rather than by ear:
 *   - the licence is read from the item's own metadata on the Internet
 *     Archive, not assumed from the collection it sits in;
 *   - NonCommercial and NoDerivatives licences are rejected outright, because
 *     this app takes payments and plays excerpts;
 *   - a named creator is required, since CC BY is unusable without one, and a
 *     label's name is not accepted as an artist;
 *   - titles and artists are in Latin script, because a credit is displayed
 *     verbatim and one nobody here can read is one nobody has checked.
 *
 * What has NOT been verified is how any of it sounds.
 *
 * The audio is this site's own copy of the liveliest minute of each track,
 * made by scripts/build-music-clips.mjs. An activity has the screen for six
 * seconds, and the archive can take ten to start sending a song.
 */
const TRACKS: Omit<LibraryTrack, 'uri' | 'durationSeconds'>[] = [
  {
    id: 'ia-gt458steamflow-withtrainsandbones-d5e0d1',
    title: "Railway To Nowhere",
    artist: "Mad God",
    mood: 'Chill',
    licence: 'CC0',
    sourceUrl: 'https://archive.org/details/gt458SteamFlow-WithTrainsAndBones',
  },
  {
    id: 'ia-blunderwood-geo-sync-deluxe-d3d624',
    title: "Mir",
    artist: "BLUnderwood",
    mood: 'Chill',
    licence: 'CC-BY',
    attribution: "Mir by BLUnderwood (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/BLUnderwood_Geo_Sync_Deluxe',
  },
  {
    id: 'ia-every-effect-on-you-38790b',
    title: "Every Effect on You",
    artist: "Mike Carrier",
    mood: 'Dreamy',
    licence: 'CC-BY',
    attribution: "Every Effect on You by Mike Carrier (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/every_effect_on_you',
  },
  {
    id: 'ia-tranz060taletwist-wryway-4944a2',
    title: "Km 001",
    artist: "Tale Twist",
    mood: 'Dreamy',
    licence: 'CC-BY',
    attribution: "Km 001 by Tale Twist (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/tranz060TaleTwist-WryWay',
  },
  {
    id: 'ia-sputnikrecords010-818330',
    title: "Good morning mr. Moore",
    artist: "Railway dog",
    mood: 'Warm',
    licence: 'CC0',
    sourceUrl: 'https://archive.org/details/SPUTNIKRECORDS010',
  },
  {
    id: 'ia-gt417mxbxcx-triesspokenword-218d44',
    title: "Extinquish this Flame",
    artist: "Matt Builds Character",
    mood: 'Warm',
    licence: 'CC0',
    sourceUrl: 'https://archive.org/details/gt417Mxbxcx-...triesSpokenWord',
  },
  {
    id: 'ia-elevatormusic-10e13d',
    title: "elevatormusic",
    artist: "Digi Hartatak",
    mood: 'Upbeat',
    licence: 'CC-BY',
    attribution: "elevatormusic by Digi Hartatak (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/elevatormusic',
  },
  {
    id: 'ia-ps-acidplanetcollection-a96756',
    title: "Breath Out (FrouFrou Remix)",
    artist: "Tobias Peterson",
    mood: 'Upbeat',
    licence: 'CC-BY',
    attribution: "Breath Out (FrouFrou Remix) by Tobias Peterson (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/PS-ACIDplanetCollection',
  },
  {
    id: 'ia-tou255-f874b3',
    title: "House Trancefusion (Beat Doctor remix)",
    artist: "Risey",
    mood: 'Energetic',
    licence: 'CC-BY',
    attribution: "House Trancefusion (Beat Doctor remix) by Risey (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/tou255',
  },
  {
    id: 'ia-tou252-51abfc',
    title: "Force Of Nature (original mix)",
    artist: "Redmann",
    mood: 'Energetic',
    licence: 'CC-BY',
    attribution: "Force Of Nature (original mix) by Redmann (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/tou252',
  },
  {
    id: 'ia-pcfree-5414a2',
    title: "PCFree",
    artist: "Deadman & Digi Hartatak",
    mood: 'Focused',
    licence: 'CC-BY',
    attribution: "PCFree by Deadman & Digi Hartatak (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/pcfree',
  },
  {
    id: 'ia-shaggyhaggard-anthem-201411-1ee96f',
    title: "Anthem",
    artist: "Shaggy Haggard",
    mood: 'Focused',
    licence: 'CC-BY',
    attribution: "Anthem by Shaggy Haggard (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/ShaggyHaggard-Anthem_201411',
  },
  {
    id: 'ia-chenard-walcker-sweet-kali-breathe-19bc0b',
    title: "Bolly Baby",
    artist: "Chenard Walcker",
    mood: 'Playful',
    licence: 'CC-BY',
    attribution: "Bolly Baby by Chenard Walcker (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/chenard_walcker-sweet_kali_breathe',
  },
  {
    id: 'ia-j-me-the-nameless-e2168b',
    title: "thenameless",
    artist: "MC J-Me",
    mood: 'Playful',
    licence: 'CC-BY',
    attribution: "thenameless by MC J-Me (CC BY), excerpt, via the Internet Archive",
    sourceUrl: 'https://archive.org/details/j_me_the_nameless',
  },
];

type Clip = { seconds: number; moment: number; shape: string };

/** Absolute on a phone, where there is no page for a relative path to belong to. */
export const BUILT_IN_TRACKS: LibraryTrack[] = TRACKS.map((track) => {
  const clip = (clips as Record<string, Clip>)[track.id];
  return {
    ...track,
    uri: `https://thethirdspaceapp.com/music/${track.id}.m4a`,
    durationSeconds: clip.seconds,
    moment: clip.moment,
    shape: clip.shape,
  };
});
