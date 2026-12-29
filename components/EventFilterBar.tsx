import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Color, Radius, Space, Type } from '../constants/design';
import {
  activeFilterCount,
  collectTags,
  collectTypes,
  emptyFilters,
  type DateBand,
  type EventFilters,
  type PriceBand,
} from '../lib/eventFilters';
import { PAID_ACTIVITIES } from '../lib/config';
import { SORTS, type SortKey } from '../lib/eventSort';
import { categoryByLabel } from '../lib/taxonomy';
import type { Event } from '../lib/types';
import Icon from './Icon';
import Button, { IconButton } from './ui/Button';
import { Choice } from './ui/Chip';
import Field from './ui/Field';

const PRICES: { value: PriceBand; label: string }[] = [
  { value: 'any', label: 'Any price' },
  { value: 'free', label: 'Free' },
  { value: 'under15', label: 'Under €15' },
  { value: 'under50', label: 'Under €50' },
];

const DATES: { value: DateBand; label: string }[] = [
  { value: 'any', label: 'Any day' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
];

/**
 * Searching, sorting and filtering, for Cards.
 *
 * Only offers kinds and tags that are actually on, so nothing here can lead to
 * an empty screen by itself.
 */
export default function EventFilterBar({
  events,
  filters,
  onFilters,
  sort,
  onSort,
  resultCount,
}: {
  events: Event[];
  filters: EventFilters;
  onFilters: (next: EventFilters) => void;
  sort: SortKey;
  onSort: (next: SortKey) => void;
  resultCount: number;
}) {
  const [open, setOpen] = useState(false);
  const tags = useMemo(() => collectTags(events, 14), [events]);
  const types = useMemo(() => collectTypes(events), [events]);
  const count = activeFilterCount({ ...filters, query: '' });
  const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  return (
    <View style={{ gap: Space.md }}>
      <View style={styles.search}>
        <View style={{ flex: 1 }}>
          <Field
            icon="search"
            value={filters.query}
            onChangeText={(query) => onFilters({ ...filters, query })}
            placeholder="Search activities, places, people"
            returnKeyType="search"
            autoCorrect={false}
            trailing={
              filters.query ? (
                <Pressable
                  onPress={() => onFilters({ ...filters, query: '' })}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                >
                  <Icon name="close" size={14} color={Color.text3} />
                </Pressable>
              ) : null
            }
          />
        </View>
        <IconButton
          name="sliders"
          label={open ? 'Hide filters' : 'Filters'}
          size={50}
          tone={open || count > 0 ? 'indigo' : 'surface'}
          badge={count}
          onPress={() => setOpen(!open)}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="radiogroup"
        accessibilityLabel="Sort by"
        contentContainerStyle={styles.row}
      >
        <Icon name="sort" size={17} color={Color.text3} />
        {SORTS.filter((option) => PAID_ACTIVITIES || option.key !== 'cheapest').map((option) => (
          <Choice key={option.key} as="radio" label={option.label} selected={sort === option.key} onPress={() => onSort(option.key)} />
        ))}
      </ScrollView>

      {open && (
        <View style={styles.panel}>
          <Group label="When">
            {DATES.map((option) => (
              <Choice
                key={option.value}
                label={option.label}
                selected={filters.date === option.value}
                onPress={() => onFilters({ ...filters, date: option.value })}
              />
            ))}
          </Group>
          {PAID_ACTIVITIES && (
            <Group label="Price">
              {PRICES.map((option) => (
                <Choice
                  key={option.value}
                  label={option.label}
                  selected={filters.price === option.value}
                  onPress={() => onFilters({ ...filters, price: option.value })}
                />
              ))}
            </Group>
          )}
          {types.length > 0 && (
            <Group label="Kind">
              {types.map((type) => (
                <Choice
                  key={type}
                  label={type}
                  icon={categoryByLabel(type)?.icon}
                  selected={filters.types.includes(type)}
                  onPress={() => onFilters({ ...filters, types: toggle(filters.types, type) })}
                />
              ))}
            </Group>
          )}
          {tags.length > 0 && (
            <Group label="Tags">
              {tags.map((tag) => (
                <Choice
                  key={tag}
                  label={tag}
                  selected={filters.tags.includes(tag)}
                  onPress={() => onFilters({ ...filters, tags: toggle(filters.tags, tag) })}
                />
              ))}
            </Group>
          )}
          <View style={styles.foot}>
            <Text accessibilityLiveRegion="polite" style={[Type.small, { color: Color.text2, flex: 1 }]}>
              {resultCount === 1 ? '1 activity' : `${resultCount} activities`}
            </Text>
            {count > 0 && (
              <Button title="Clear" size="sm" variant="quiet" onPress={() => onFilters({ ...emptyFilters, query: filters.query })} />
            )}
          </View>
        </View>
      )}
    </View>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 9 }}>
      <Text style={[Type.label, { color: Color.text2 }]}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row: { gap: 8, alignItems: 'center' },
  panel: {
    gap: 18,
    padding: Space.lg,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: Color.line,
    backgroundColor: Color.raised,
  },
  foot: { flexDirection: 'row', alignItems: 'center', minHeight: 36 },
});
