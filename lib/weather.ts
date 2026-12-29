import { getEventStart } from './eventTime';
import { hasCoords } from './geo';
import type { Event } from './types';

/**
 * What the sky will be doing at an activity.
 *
 * Forecasts come from Open-Meteo by way of our own server (api/weather), which
 * keeps visitors' addresses away from a third party and lets one answer serve
 * everyone looking at the same part of town. Nothing about the person is sent:
 * the coordinates are the activity's, rounded to about ten kilometres.
 */

export type Sky = 'clear' | 'cloudy' | 'rain';

export type Weather = {
  sky: Sky;
  /** Degrees Celsius. */
  temperature: number;
  /** How far ahead the activity is; a forecast is worth less the further out. */
  daysAhead: number;
};

/** The hourly answer api/weather returns: parallel arrays, times in epoch seconds. */
export type Forecast = {
  time: number[];
  temperature: number[];
  /** Chance of rain or snow, 0 to 100. */
  wet: number[];
  /** Cloud cover, 0 to 100. */
  cloud: number[];
};

/** Further out than this, a forecast is a guess and is not used. */
export const FORECAST_DAYS = 6;

const DAY = 86_400_000;

/** The grid square an activity falls in: neighbours share one request. */
export const cellFor = (event: Event): string | null => {
  if (!hasCoords(event)) return null;
  const round = (value: number) => (Math.round(value * 10) / 10).toFixed(1);
  return `${round(Number(event.latitude))},${round(Number(event.longitude))}`;
};

export const isForecastable = (event: Event, now: Date): boolean => {
  const start = getEventStart(event);
  if (!start || !cellFor(event)) return false;
  const ahead = start.getTime() - now.getTime();
  return ahead > -3_600_000 && ahead < FORECAST_DAYS * DAY;
};

/** The weather over the activity's own hours, not the whole day's. */
export const weatherAt = (
  event: Event,
  forecast: Forecast | null | undefined,
  now: Date
): Weather | null => {
  const start = getEventStart(event);
  if (!start || !forecast?.time?.length || !isForecastable(event, now)) return null;

  const from = start.getTime() / 1000;
  const hours = Math.max(1, Math.min(6, Math.round((event.durationMinutes || 120) / 60)));
  const until = from + hours * 3600;

  const slots = forecast.time
    .map((time, index) => ({ time, index }))
    .filter(({ time }) => time > from - 3600 && time < until)
    .map(({ index }) => index);
  if (!slots.length) return null;

  const mean = (values: number[]) =>
    slots.reduce((sum, index) => sum + (values[index] ?? 0), 0) / slots.length;
  // The worst hour decides whether to bring an umbrella; the average, the light.
  const wettest = Math.max(...slots.map((index) => forecast.wet[index] ?? 0));

  return {
    sky: wettest >= 50 ? 'rain' : mean(forecast.cloud) >= 65 ? 'cloudy' : 'clear',
    temperature: Math.round(mean(forecast.temperature)),
    daysAhead: Math.max(0, (start.getTime() - now.getTime()) / DAY),
  };
};

const OUTDOOR_TYPES = new Set(['outdoor']);
const OUTDOOR_TAGS = new Set([
  'outdoor', 'outdoors', 'park', 'beach', 'hiking', 'garden', 'picnic', 'walking', 'cycling',
  'running', 'rooftop', 'clean-up',
]);

/**
 * Whether it happens outside. What the host said wins; activities created
 * before the question existed are judged by their type and tags.
 */
export const isOutdoors = (event: Pick<Event, 'type' | 'tags'> & { outdoors?: boolean }): boolean => {
  if (typeof event.outdoors === 'boolean') return event.outdoors;
  if (OUTDOOR_TYPES.has((event.type || '').trim().toLowerCase())) return true;
  return (event.tags || []).some((tag) => OUTDOOR_TAGS.has(tag.trim().toLowerCase()));
};

/**
 * How the weather bears on going, 0 to 1. Neutral at 0.5 without a forecast.
 *
 * Rain sinks something outdoors and gently favours something in; a clear sky
 * does the reverse. Both fade as the forecast gets less certain.
 */
export const weatherScore = (event: Event, weather: Weather | null): number => {
  if (!weather) return 0.5;

  const outside = isOutdoors(event);
  const cold = weather.temperature <= 4;
  const pull = outside
    ? weather.sky === 'rain'
      ? -1
      : cold
        ? -0.5
        : weather.sky === 'clear'
          ? 1
          : 0.3
    : weather.sky === 'rain' || cold
      ? 0.5
      : 0;

  const certainty = weather.daysAhead <= 3 ? 1 : 0.5;
  return 0.5 + 0.5 * pull * certainty;
};

/** Worth mentioning only when it changes the plan. */
export const weatherReason = (event: Event, weather: Weather | null): string | null => {
  if (!weather) return null;
  const degrees = `${weather.temperature}°`;
  if (isOutdoors(event)) {
    if (weather.sky === 'rain') return `Rain likely, ${degrees}`;
    if (weather.sky === 'clear') return `Clear sky, ${degrees}`;
    return null;
  }
  return weather.sky === 'rain' ? 'Indoors while it rains' : null;
};
