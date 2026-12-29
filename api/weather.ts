import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Hourly forecast for one part of town, from Open-Meteo.
 *
 * Called with the coordinates of an activity, never of a person, and already
 * rounded to a tenth of a degree. Going through here rather than straight from
 * the browser keeps visitors' addresses out of a third party's logs and means
 * one upstream request covers everybody looking at the same neighbourhood.
 */
export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== 'GET') {
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const read = (value: string | string[] | undefined, limit: number) => {
    const text = Array.isArray(value) ? value[0] : value;
    if (!text || !/^-?\d{1,3}(\.\d)?$/.test(text)) return null;
    const number = Number(text);
    return Math.abs(number) <= limit ? number : null;
  };
  const lat = read(request.query.lat, 90);
  const lon = read(request.query.lon, 180);
  if (lat === null || lon === null) {
    return response.status(400).json({ error: 'lat and lon are required, to one decimal' });
  }

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lon));
  url.searchParams.set('hourly', 'temperature_2m,precipitation_probability,cloud_cover');
  url.searchParams.set('forecast_days', '7');
  url.searchParams.set('timeformat', 'unixtime');

  try {
    const upstream = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) throw new Error(`Open-Meteo returned ${upstream.status}`);
    const { hourly } = (await upstream.json()) as { hourly: Record<string, number[]> };

    response.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=21600');
    return response.status(200).json({
      time: hourly.time,
      temperature: hourly.temperature_2m,
      wet: hourly.precipitation_probability,
      cloud: hourly.cloud_cover,
    });
  } catch (error) {
    console.error('Forecast failed:', error);
    // Short, so one bad minute upstream is not remembered for two hours.
    response.setHeader('Cache-Control', 'public, s-maxage=60');
    return response.status(502).json({ error: 'No forecast right now' });
  }
}
