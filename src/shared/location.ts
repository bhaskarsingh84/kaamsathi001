export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface SectorCoord extends GeoPoint {
  name: string;
}

export const GURUGRAM_SECTORS: SectorCoord[] = [
  { name: 'Sector 29', lat: 28.4694, lon: 77.0626 },
  { name: 'Sector 31', lat: 28.4526, lon: 77.0504 },
  { name: 'Sector 40', lat: 28.4508, lon: 77.0596 },
  { name: 'Sector 43', lat: 28.4557, lon: 77.0811 },
  { name: 'Sector 45', lat: 28.4426, lon: 77.0641 },
  { name: 'Sector 46', lat: 28.4368, lon: 77.0574 },
  { name: 'Sector 49', lat: 28.4128, lon: 77.0488 },
  { name: 'Sector 50', lat: 28.4184, lon: 77.0647 },
  { name: 'Sector 52', lat: 28.4369, lon: 77.0837 },
  { name: 'Sector 55', lat: 28.4237, lon: 77.1011 },
  { name: 'Sector 56', lat: 28.4249, lon: 77.1059 },
  { name: 'Sector 57', lat: 28.4191, lon: 77.0882 },
  { name: 'DLF Phase 1', lat: 28.4744, lon: 77.0992 },
  { name: 'DLF Phase 2', lat: 28.4862, lon: 77.0853 },
  { name: 'Sushant Lok', lat: 28.4622, lon: 77.0804 },
  { name: 'Udyog Vihar', lat: 28.5015, lon: 77.0831 },
];

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function findNearestGurugramSector(point: GeoPoint): { sector: string; distanceKm: number } | null {
  let best: { sector: string; distanceKm: number } | null = null;
  for (const s of GURUGRAM_SECTORS) {
    const dist = haversineKm(point, s);
    if (!best || dist < best.distanceKm) {
      best = { sector: s.name, distanceKm: Math.round(dist * 10) / 10 };
    }
  }
  if (best && best.distanceKm <= 45) {
    return best;
  }
  return null;
}

export function normalizeSearchToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesTradeOrText(haystack: string, queryText: string): boolean {
  const q = normalizeSearchToken(queryText);
  if (!q) return true;
  const compactHaystack = haystack.replace(/\s+/g, '');
  const compactQ = q.replace(/\s+/g, '');
  if (haystack.includes(q) || compactHaystack.includes(compactQ)) {
    return true;
  }
  // Handle simple English plural forms like "electricians" -> "electrician"
  if (q.endsWith('s') && q.length > 3) {
    const singular = q.slice(0, -1);
    if (haystack.includes(singular) || compactHaystack.includes(singular.replace(/\s+/g, ''))) {
      return true;
    }
  }
  return false;
}

export function isRequestRelevantToWorker(
  request: { trade: string; title: string; details: string },
  worker: { trade: string; skills: string[] },
): { relevant: boolean; reason: string } {
  if (request.trade === worker.trade) {
    return { relevant: true, reason: `Matches trade: ${worker.trade}` };
  }
  const reqText = `${request.title} ${request.details}`.toLowerCase();
  for (const rawSkill of worker.skills) {
    const skill = rawSkill.trim().toLowerCase();
    if (skill.length >= 3) {
      const tokens = skill.split(/[\s,&/]+/).filter((t) => t.length >= 3);
      if (reqText.includes(skill) || tokens.some((token) => reqText.includes(token))) {
        return { relevant: true, reason: `Matches skill: ${rawSkill}` };
      }
    }
  }
  return { relevant: false, reason: '' };
}

export interface SearchableWorkerItem {
  id: string;
  name: string;
  trade: string;
  area: string;
  skills: string[];
  bio: string;
  isAvailableToday?: boolean;
  verificationStatus?: string;
}

export function searchRelevantWorkers<T extends SearchableWorkerItem>(
  workers: T[],
  searchQuery: string,
  preferredTrade?: string,
  preferredArea?: string,
  onlyRelevantTrade = false,
): T[] {
  const q = normalizeSearchToken(searchQuery);
  const filtered = workers.filter((w) => {
    if (onlyRelevantTrade && preferredTrade && w.trade !== preferredTrade) {
      const bioAndSkills = `${w.bio} ${w.skills.join(' ')}`.toLowerCase();
      if (!bioAndSkills.includes(preferredTrade.toLowerCase())) {
        return false;
      }
    }
    if (!q) return true;
    const haystack = `${w.name} ${w.trade} ${w.area} ${w.skills.join(' ')} ${w.bio}`.toLowerCase();
    return matchesTradeOrText(haystack, q);
  });

  return [...filtered].sort((a, b) => {
    const score = (w: T): number => {
      let s = 0;
      if (preferredTrade && w.trade === preferredTrade) s += 4;
      if (preferredArea && matchesTradeOrText(w.area.toLowerCase(), preferredArea)) s += 2;
      if (w.verificationStatus === 'verified') s += 1;
      if (w.isAvailableToday) s += 1;
      return s;
    };
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

