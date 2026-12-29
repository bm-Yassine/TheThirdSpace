import React from 'react';

import { findQuality } from '../lib/ratingQualities';
import { Tag } from './ui/Chip';

/** A quality someone has been given, and how often. */
export default function QualityBadge({ qualityKey, count }: { qualityKey: string; count?: number }) {
  const quality = findQuality(qualityKey);
  const label = quality?.label ?? qualityKey;
  return (
    <Tag
      label={count && count > 1 ? `${label}, ${count} times` : label}
      icon={quality?.icon ?? 'sparkle'}
      hue={quality?.hue ?? 'indigo'}
    />
  );
}
