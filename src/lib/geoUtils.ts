export function parseCoord(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

export function isValidCoordPair(latRaw: string, lonRaw: string): boolean {
  const lat = parseCoord(latRaw);
  const lon = parseCoord(lonRaw);
  return lat !== null && lon !== null && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

export function getValidCoords(latRaw: string, lonRaw: string): { lat: number; lon: number } | null {
  const lat = parseCoord(latRaw);
  const lon = parseCoord(lonRaw);
  if (lat === null || lon === null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

/**
 * Estrae latitudine e longitudine da una coppia testuale (es. "40.640123, 17.941234")
 * oppure da un link Google Maps (@lat,lon, q=lat,lon, destination=lat,lon, ll=lat,lon).
 */
export function parseCoordPairOrUrl(raw: string): { lat: string; lon: string } | null {
  const text = raw.trim();
  if (!text) return null;

  const patterns = [
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /[?&](?:q|query|destination|ll|center)=(-?\d{1,2}\.\d+)(?:%2C|,|\s+)(-?\d{1,3}\.\d+)/i,
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /^(-?\d{1,2}[.,]\d+)\s*[,;\s]+\s*(-?\d{1,3}[.,]\d+)$/,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (!match) continue;
    const lat = Number(match[1].replace(',', '.'));
    const lon = Number(match[2].replace(',', '.'));
    if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      return { lat: lat.toFixed(6), lon: lon.toFixed(6) };
    }
  }

  return null;
}

export function buildGoogleMapsNavUrl(latRaw: string, lonRaw: string): string | null {
  const coords = getValidCoords(latRaw, lonRaw);
  if (!coords) return null;
  const pair = `${coords.lat.toFixed(6)},${coords.lon.toFixed(6)}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(pair)}`;
}

export function buildGoogleMapsViewUrl(latRaw: string, lonRaw: string): string | null {
  const coords = getValidCoords(latRaw, lonRaw);
  if (!coords) return null;
  const pair = `${coords.lat.toFixed(6)},${coords.lon.toFixed(6)}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pair)}`;
}

export function formatCoordPair(latRaw: string, lonRaw: string): string {
  const coords = getValidCoords(latRaw, lonRaw);
  if (!coords) return '';
  return `${coords.lat.toFixed(6)}, ${coords.lon.toFixed(6)}`;
}
