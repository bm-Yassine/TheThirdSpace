import React, { useEffect } from 'react';
import {
  Image,
  Platform,
  StyleSheet,
  View,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

import { Night } from '../constants/design';
import { pictureFor } from '../lib/coverLibrary';
import type { Event, EventMedia } from '../lib/types';

/**
 * The full-bleed background of an event card.
 *
 * Renders whichever the host chose, a photo or a video.
 *
 * Only the card in view plays. Muted and looping, because the feed's own
 * soundtrack owns the audio and a video unmuting itself over it would be a
 * mess.
 */

/** The media an event leads with: its first item, or its imageUrl. */
export const primaryMedia = (event: Event): EventMedia | null => {
  const first = event?.media?.[0];
  if (first?.uri) return first;
  if (event?.imageUrl) return { uri: event.imageUrl, type: 'image' };
  return null;
};

export default function EventMediaBackground({
  event,
  active,
  style,
  blurRadius = 0,
  shape = 'tall',
}: {
  event: Event;
  /** True when this card is the one on screen. */
  active: boolean;
  style?: StyleProp<ViewStyle & ImageStyle>;
  /**
   * Blurs the background. Cards use this: the media is scenery behind the
   * event's text, and sharp detail competes with it for attention. Discover
   * shows the media full-bleed and leaves it alone.
   */
  blurRadius?: number;
  /** What it is about to fill, so the right crop is fetched. */
  shape?: 'tall' | 'wide' | 'small';
}) {
  const media = primaryMedia(event);
  const isVideo = media?.type === 'video';

  const player = useVideoPlayer(isVideo ? media!.uri : null, (instance) => {
    instance.loop = true;
    instance.muted = true;
  });

  useEffect(() => {
    if (!isVideo || !player) return;
    try {
      if (active) player.play();
      else player.pause();
    } catch {
      // Player torn down between renders; nothing to do.
    }
  }, [active, isVideo, player]);

  if (!media) return <View style={[styles.fill, styles.placeholder, style]} />;

  if (isVideo) {
    const video = (
      <VideoView
        style={styles.fill}
        player={player}
        contentFit="cover"
        nativeControls={false}
        // The feed is the control surface; the video is scenery.
        allowsFullscreen={false}
        allowsPictureInPicture={false}
      />
    );

    // Image takes blurRadius on every platform, but VideoView does not, so a
    // blurred video has to go through a CSS filter on its container. That is
    // web-only; on native the card's scrim carries the separation instead.
    return (
      <View
        style={[
          styles.fill,
          blurRadius && Platform.OS === 'web'
            ? ({ filter: `blur(${blurRadius}px)` } as unknown as ViewStyle)
            : null,
          style,
        ]}
      >
        {video}
      </View>
    );
  }

  return (
    <Image
      source={{ uri: pictureFor(media.uri, shape) }}
      style={[styles.fill, style as StyleProp<ImageStyle>]}
      resizeMode="cover"
      blurRadius={blurRadius || undefined}
    />
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  placeholder: { backgroundColor: Night.ground },
});
