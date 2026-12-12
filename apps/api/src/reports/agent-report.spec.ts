import {
  agentReport,
  type AgentEvent,
  type ReportAgent,
} from './agent-report.js';

const agents: ReportAgent[] = [
  { id: 'a', displayName: 'Akinyi', active: true, openNow: 2 },
  { id: 'b', displayName: 'Baraka', active: true, openNow: 0 },
  { id: 'c', displayName: 'Chebet', active: false, openNow: 0 },
];

const ev = (
  orderId: string,
  toStatus: AgentEvent['toStatus'],
  agentId: string | null,
): AgentEvent => ({ orderId, toStatus, agentId });

describe('agentReport', () => {
  it('counts each agent’s orders by what happened to them', () => {
    const rows = agentReport(agents, [
      ev('o1', 'ASSIGNED', 'a'),
      ev('o1', 'DISPATCHED', 'a'),
      ev('o1', 'DELIVERED', 'a'),
      ev('o2', 'ASSIGNED', 'a'),
      ev('o2', 'UNRESPONSIVE', 'a'),
      ev('o2', 'UNRESPONSIVE', 'a'),
      ev('o2', 'RESCHEDULED', 'a'),
      ev('o2', 'ASSIGNED', 'a'), // given again after the reschedule
      ev('o3', 'ASSIGNED', 'b'),
      ev('o3', 'CANCELLED', 'b'),
    ]);
    expect(rows[0]).toMatchObject({
      agentId: 'a',
      assigned: 2,
      delivered: 1,
      unresponsive: 2,
      rescheduled: 1,
      cancelled: 0,
      deliveredRate: 100,
      openNow: 2,
    });
    expect(rows[1]).toMatchObject({
      agentId: 'b',
      assigned: 1,
      delivered: 0,
      cancelled: 1,
      deliveredRate: 0,
    });
  });

  it('ignores rows with no agent or an unknown agent', () => {
    const rows = agentReport(agents, [
      ev('o1', 'UNRESPONSIVE', null), // manager could not reach at confirmation
      ev('o2', 'DELIVERED', 'zz'),
    ]);
    expect(rows.every((row) => row.delivered === 0)).toBe(true);
    expect(rows.every((row) => row.unresponsive === 0)).toBe(true);
  });

  it('shows no rate before anything finished', () => {
    const rows = agentReport(agents, [ev('o1', 'ASSIGNED', 'b')]);
    expect(rows.find((row) => row.agentId === 'b')?.deliveredRate).toBeNull();
  });

  it('rounds the rate to whole percent', () => {
    const rows = agentReport(agents, [
      ev('o1', 'DELIVERED', 'a'),
      ev('o2', 'DELIVERED', 'a'),
      ev('o3', 'CANCELLED', 'a'),
    ]);
    expect(rows[0]?.deliveredRate).toBe(67);
  });

  it('leaves out a disabled agent with nothing to show, keeps a busy one', () => {
    expect(agentReport(agents, []).map((row) => row.agentId)).toEqual([
      'a',
      'b',
    ]);
    const rows = agentReport(agents, [ev('o9', 'DELIVERED', 'c')]);
    expect(rows.map((row) => row.agentId)).toEqual(['c', 'a', 'b']);
  });

  it('sorts by deliveries, then by name', () => {
    const rows = agentReport(agents, [ev('o1', 'DELIVERED', 'b')]);
    expect(rows.map((row) => row.agentId)).toEqual(['b', 'a']);
  });
});
