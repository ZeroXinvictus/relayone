export type CooldownEntry = {
  id: string;
  providerId: string;
  providerName: string;
  keyIndex: number;
  status: number;
  reason: string;
  until: number;
  createdAt: number;
};

const globalCooldown = globalThis as typeof globalThis & {
  __relayOneCooldowns?: Map<string, CooldownEntry>;
};

function getMap(): Map<string, CooldownEntry> {
  if (!globalCooldown.__relayOneCooldowns) {
    globalCooldown.__relayOneCooldowns = new Map<string, CooldownEntry>();
  }
  return globalCooldown.__relayOneCooldowns;
}

export function makeCooldownId(providerId: string, keyIndex: number): string {
  return `${providerId}:${keyIndex}`;
}

export function isKeyCoolingDown(providerId: string, keyIndex: number): boolean {
  const map = getMap();
  const id = makeCooldownId(providerId, keyIndex);
  const entry = map.get(id);
  if (!entry) return false;
  if (Date.now() >= entry.until) {
    map.delete(id);
    return false;
  }
  return true;
}

export function markKeyCooldown(
  providerId: string,
  providerName: string,
  keyIndex: number,
  status: number,
  reason: string,
  durationSec = 60
): CooldownEntry {
  const now = Date.now();
  const id = makeCooldownId(providerId, keyIndex);
  const entry: CooldownEntry = {
    id,
    providerId,
    providerName,
    keyIndex,
    status,
    reason: reason.slice(0, 200),
    until: now + Math.max(10, Math.min(durationSec, 3600)) * 1000,
    createdAt: now
  };
  getMap().set(id, entry);
  return entry;
}

export function getActiveCooldowns(): Array<CooldownEntry & { remainingSec: number }> {
  const map = getMap();
  const now = Date.now();
  const active: Array<CooldownEntry & { remainingSec: number }> = [];
  for (const [id, entry] of map.entries()) {
    if (now >= entry.until) {
      map.delete(id);
      continue;
    }
    active.push({
      ...entry,
      remainingSec: Math.max(1, Math.ceil((entry.until - now) / 1000))
    });
  }
  return active.sort((a, b) => a.until - b.until);
}

export function clearCooldown(id?: string): void {
  const map = getMap();
  if (!id) {
    map.clear();
    return;
  }
  map.delete(id);
}
