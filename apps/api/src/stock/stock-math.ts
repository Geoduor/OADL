// Pure stock arithmetic (docs/DATA_MODEL.md, StockMovement). No database.

export interface Level {
  onHand: number;
  reserved: number;
}

export interface Needed {
  productId: string;
  quantity: number;
}

export interface Shortfall {
  productId: string;
  needed: number;
  available: number;
}

// Available = on hand minus what open orders already reserve. Can be
// negative (an overridden assignment, or a delivery without stock).
export function available(level: Level | undefined): number {
  return (level?.onHand ?? 0) - (level?.reserved ?? 0);
}

// The items an agent cannot cover. Empty means the order can be assigned.
export function findShortfalls(
  levels: ReadonlyMap<string, Level>,
  needed: readonly Needed[],
): Shortfall[] {
  const totals = new Map<string, number>();
  for (const item of needed) {
    totals.set(
      item.productId,
      (totals.get(item.productId) ?? 0) + item.quantity,
    );
  }
  const result: Shortfall[] = [];
  for (const [productId, quantity] of totals) {
    const have = available(levels.get(productId));
    if (have < quantity) {
      result.push({ productId, needed: quantity, available: have });
    }
  }
  return result;
}

export interface Shortage {
  agentId: string;
  productId: string;
  // Below zero: how many units the agent's open orders need beyond what
  // they hold.
  available: number;
}

const pairKey = (agentId: string, productId: string) =>
  `${agentId}:${productId}`;

// Agent and product pairs whose free stock is below zero.
export function shortPairs(
  levels: ReadonlyMap<string, ReadonlyMap<string, Level>>,
): Set<string> {
  const result = new Set<string>();
  for (const [agentId, perAgent] of levels) {
    for (const [productId, level] of perAgent) {
      if (available(level) < 0) result.add(pairKey(agentId, productId));
    }
  }
  return result;
}

// Stock alerts: the pairs short now that were not short before the change,
// so the manager hears about a shortage once, when it starts.
export function newShortages(
  before: ReadonlySet<string>,
  after: ReadonlyMap<string, ReadonlyMap<string, Level>>,
): Shortage[] {
  const result: Shortage[] = [];
  for (const [agentId, perAgent] of after) {
    for (const [productId, level] of perAgent) {
      const have = available(level);
      if (have < 0 && !before.has(pairKey(agentId, productId))) {
        result.push({ agentId, productId, available: have });
      }
    }
  }
  return result;
}
