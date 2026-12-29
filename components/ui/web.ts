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

/**
 * What a control is right now, for screen readers.
 *
 * React Native says it with one object, which React Native Web silently drops:
 * in a browser every switch and choice was read out without saying whether it
 * was on. `pressed` is for a button that stays down; a phone calls it selected.
 */
export const stateOf = (now: {
  checked?: boolean;
  selected?: boolean;
  pressed?: boolean;
  disabled?: boolean;
  busy?: boolean;
}): any =>
  Platform.OS === 'web'
    ? {
        'aria-checked': now.checked,
        'aria-selected': now.selected,
        'aria-pressed': now.pressed,
        'aria-disabled': now.disabled || undefined,
        'aria-busy': now.busy || undefined,
      }
    : {
        accessibilityState: {
          checked: now.checked,
          selected: now.selected ?? now.pressed,
          disabled: now.disabled,
          busy: now.busy,
        },
      };

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * For a long row of choices: one stop for the Tab key, arrows to move within.
 * Goes on the row; each choice takes `tabIndex={on ? 0 : -1}`.
 */
export const arrowKeys = web({
  onKeyDown: (event: any) => {
    const step = STEP[event.key];
    if (!step) return;
    const all: HTMLElement[] = Array.from(event.currentTarget.querySelectorAll('[role="radio"]'));
    const next = all[all.indexOf(document.activeElement as HTMLElement) + step];
    if (!next) return;
    event.preventDefault();
    next.focus();
    next.click();
  },
});

export type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };
