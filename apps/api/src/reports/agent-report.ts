import type { OrderStatus } from '../generated/prisma/client.js';

// Deliveries per agent (ROADMAP Phase 2 "basic reports", built early at the
// developer's request). Read-only, from the order status history: each
// history row names the agent who holds the order after the change
// (schema.prisma, OrderStatusHistory.agentId), so a row is credited to that
// agent. Counts only, no customer details.

export interface AgentEvent {
  orderId: string;
  toStatus: OrderStatus;
  agentId: string | null;
}

export interface ReportAgent {
  id: string;
  displayName: string;
  active: boolean;
  openNow: number;
}

export interface AgentReportRow {
  agentId: string;
  agentName: string;
  active: boolean;
  // Orders given to the agent in the dates (each order once, even if it was
  // given to them again after a reschedule).
  assigned: number;
  delivered: number;
  // Times the agent marked an order "not answering" (one order can count
  // more than once: each mark is a failed attempt).
  unresponsive: number;
  rescheduled: number;
  // Orders cancelled while the agent held them.
  cancelled: number;
  // TODO(confirm): delivered out of the orders the agent finished in the
  // dates (delivered or cancelled while with them), whole percent, null when
  // none finished. Same reading as the Ads report (R3); the client may count
  // it differently (for example out of orders given).
  deliveredRate: number | null;
  // Orders with the agent right now that are not delivered or cancelled. A
  // snapshot, not limited to the dates.
  openNow: number;
}

const COUNTED: ReadonlySet<OrderStatus> = new Set([
  'ASSIGNED',
  'DELIVERED',
  'UNRESPONSIVE',
  'RESCHEDULED',
  'CANCELLED',
]);

export function agentReport(
  agents: readonly ReportAgent[],
  events: readonly AgentEvent[],
): AgentReportRow[] {
  const rows = new Map<string, AgentReportRow>();
  const assignedOrders = new Map<string, Set<string>>();
  for (const agent of agents) {
    rows.set(agent.id, {
      agentId: agent.id,
      agentName: agent.displayName,
      active: agent.active,
      assigned: 0,
      delivered: 0,
      unresponsive: 0,
      rescheduled: 0,
      cancelled: 0,
      deliveredRate: null,
      openNow: agent.openNow,
    });
    assignedOrders.set(agent.id, new Set());
  }

  for (const event of events) {
    if (!event.agentId || !COUNTED.has(event.toStatus)) continue;
    const row = rows.get(event.agentId);
    if (!row) continue;
    switch (event.toStatus) {
      case 'ASSIGNED':
        assignedOrders.get(event.agentId)?.add(event.orderId);
        break;
      case 'DELIVERED':
        row.delivered += 1;
        break;
      case 'UNRESPONSIVE':
        row.unresponsive += 1;
        break;
      case 'RESCHEDULED':
        row.rescheduled += 1;
        break;
      case 'CANCELLED':
        row.cancelled += 1;
        break;
    }
  }

  const result: AgentReportRow[] = [];
  for (const row of rows.values()) {
    row.assigned = assignedOrders.get(row.agentId)?.size ?? 0;
    const finished = row.delivered + row.cancelled;
    row.deliveredRate =
      finished === 0 ? null : Math.round((row.delivered / finished) * 100);
    const busy =
      row.assigned +
        row.delivered +
        row.unresponsive +
        row.rescheduled +
        row.cancelled +
        row.openNow >
      0;
    // A disabled agent with nothing to show is left out.
    if (row.active || busy) result.push(row);
  }
  // Most deliveries first; ties by name so the order is stable.
  return result.sort(
    (a, b) =>
      b.delivered - a.delivered || a.agentName.localeCompare(b.agentName),
  );
}
