import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The look of the app, as rules a machine can check: every icon from our own
 * set, no emoji, and every colour from the palette so both modes work.
 */
const filesIn = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : filesIn(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });

const screens = [...filesIn('app'), ...filesIn('components')];
const everything = [...screens, ...filesIn('lib'), ...filesIn('constants'), ...filesIn('api')];

const linesMatching = (paths: string[], pattern: RegExp) =>
  paths.flatMap((path) =>
    readFileSync(path, 'utf8')
      .split('\n')
      .flatMap((line, index) => (pattern.test(line) ? [`${path}:${index + 1}  ${line.trim()}`] : []))
  );

describe('visual identity', () => {
  it('finds the source it is meant to check', () => {
    assert.ok(screens.length > 30, `only ${screens.length} files`);
  });

  it('has no emoji anywhere', () => {
    // Drawn in colour by default, or asked to be. Leaves the copyright sign alone.
    assert.deepEqual(linesMatching(everything, /\p{Emoji_Presentation}|\uFE0F/u), []);
  });

  it('draws every icon from its own set', () => {
    assert.deepEqual(linesMatching(everything, /lucide|@expo\/vector-icons/), []);
  });

  it('takes every colour on a screen from the palette', () => {
    // Google's logo has to be in Google's colours, and Vercel's address has a number in it.
    const own = linesMatching(screens, /#[0-9a-f]{3,8}\b/i).filter((line) => !/#(EA4335|4285F4|FBBC05|34A853|4133)/.test(line));
    assert.deepEqual(own, []);
  });

  it('says the state of a control in a way browsers hear', () => {
    // React Native Web drops accessibilityState; stateOf() in ui/web does not.
    const lost = linesMatching(screens, /accessibilityState[=:]/).filter((line) => !line.startsWith('components/ui/web.ts'));
    assert.deepEqual(lost, []);
  });
});
