import { Platform } from 'react-native';

/**
 * Styles that only exist on the web — hover, transitions, cursors. Typed
 * loosely because React Native's own style types do not know about them.
 */
export const web = (style: Record<string, unknown>): any =>
  Platform.OS === 'web' ? style : null;

/** Eases colour and position changes, so states settle instead of snapping. */
export const eased = web({
  transitionProperty: 'background-color, border-color, opacity, transform, color',
  transitionDuration: '160ms',
  transitionTimingFunction: 'ease-out',
});

export type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };
