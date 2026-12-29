import type { Hue } from '../constants/design';
import type { IconName } from '../components/glyphs';

/**
 * The qualities people award each other after an event.
 *
 * Single source of truth: these were previously duplicated inside the rating
 * screen, so reputation badges elsewhere could not render the same icon or
 * wording.
 */

export type Quality = {
  id: string;
  label: string;
  description: string;
  icon: IconName;
  hue: Hue;
};

export const ORGANIZER_QUALITIES: Quality[] = [
  {
    id: 'organized',
    label: 'Super organized',
    description: 'Everything was perfectly planned',
    icon: 'clipboard',
    hue: 'indigo',
  },
  {
    id: 'welcoming',
    label: 'Very welcoming',
    description: 'Made everyone feel included',
    icon: 'welcome',
    hue: 'coral',
  },
  {
    id: 'energetic',
    label: 'High energy',
    description: 'Brought great energy to the event',
    icon: 'bolt',
    hue: 'gold',
  },
  {
    id: 'communicative',
    label: 'Great communicator',
    description: 'Kept everyone in the loop',
    icon: 'chat',
    hue: 'mint',
  },
];

export const ATTENDEE_QUALITIES: Quality[] = [
  {
    id: 'engaged',
    label: 'Really there',
    description: 'Actively participated throughout',
    icon: 'target',
    hue: 'indigo',
  },
  {
    id: 'respectful',
    label: 'Very respectful',
    description: 'Respectful of others and the guidelines',
    icon: 'respect',
    hue: 'mint',
  },
  {
    id: 'positive',
    label: 'Positive energy',
    description: 'Brought great vibes to the group',
    icon: 'smile',
    hue: 'gold',
  },
  {
    id: 'helpful',
    label: 'Super helpful',
    description: 'Helped others and contributed',
    icon: 'lifebuoy',
    hue: 'mint',
  },
  {
    id: 'punctual',
    label: 'Always on time',
    description: 'On time and ready to go',
    icon: 'clock',
    hue: 'indigo',
  },
  {
    id: 'enthusiastic',
    label: 'Very enthusiastic',
    description: 'Showed genuine enthusiasm',
    icon: 'sparkle',
    hue: 'coral',
  },
];

const ALL = [...ORGANIZER_QUALITIES, ...ATTENDEE_QUALITIES];

/**
 * Looks a quality up by id, or by label for reputation counts that were
 * aggregated by label before ids were stored.
 */
export const findQuality = (key?: string | null): Quality | undefined => {
  if (!key) return undefined;
  return ALL.find((quality) => quality.id === key || quality.label === key);
};

export const qualitiesFor = (role: 'organizer' | 'attendee') =>
  role === 'organizer' ? ORGANIZER_QUALITIES : ATTENDEE_QUALITIES;
