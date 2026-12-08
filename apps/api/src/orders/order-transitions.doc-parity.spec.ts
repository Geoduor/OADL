import {
  TRANSITIONS,
  findTransition,
  type Actor,
  type OrderStatusName,
} from './order-transitions.js';

// The expected table below is copied from docs/ORDER_LIFECYCLE.md ("Transition
// rules"), NOT from order-transitions.ts. If the code and the doc disagree,
// this spec fails on purpose: stop and flag it (AGENTS.md section 2). Do not
// edit this table to match the code without the doc (and Geofry) agreeing.
const STATUSES: OrderStatusName[] = [
  'PLACED',
  'CONFIRMED',
  'ASSIGNED',
  'DISPATCHED',
  'DELIVERED',
  'UNRESPONSIVE',
  'RESCHEDULED',
  'CANCELLED',
];
const FINAL: OrderStatusName[] = ['DELIVERED', 'CANCELLED'];

type Expected = {
  from: OrderStatusName;
  to: OrderStatusName;
  actors: Actor[]; // sorted
  needs?: 'reason' | 'agent' | 'date' | 'payment';
  differentAgent?: true;
  countsAttempt?: true;
  clearsAgent?: true;
};

const EXPECTED: Expected[] = [
  { from: 'PLACED', to: 'CONFIRMED', actors: ['MANAGER'] },
  {
    from: 'PLACED',
    to: 'UNRESPONSIVE',
    actors: ['MANAGER'],
    countsAttempt: true,
  },
  { from: 'PLACED', to: 'CANCELLED', actors: ['MANAGER'], needs: 'reason' },

  { from: 'CONFIRMED', to: 'ASSIGNED', actors: ['MANAGER'], needs: 'agent' },
  { from: 'CONFIRMED', to: 'CANCELLED', actors: ['MANAGER'], needs: 'reason' },

  { from: 'ASSIGNED', to: 'DISPATCHED', actors: ['AGENT'] },
  {
    from: 'ASSIGNED',
    to: 'UNRESPONSIVE',
    actors: ['AGENT'],
    countsAttempt: true,
  },
  {
    from: 'ASSIGNED',
    to: 'RESCHEDULED',
    actors: ['AGENT', 'MANAGER'],
    needs: 'date',
  },
  {
    from: 'ASSIGNED',
    to: 'ASSIGNED',
    actors: ['MANAGER'],
    needs: 'agent',
    differentAgent: true,
  },
  { from: 'ASSIGNED', to: 'CANCELLED', actors: ['MANAGER'], needs: 'reason' },

  { from: 'DISPATCHED', to: 'DELIVERED', actors: ['AGENT'], needs: 'payment' },
  {
    from: 'DISPATCHED',
    to: 'UNRESPONSIVE',
    actors: ['AGENT'],
    countsAttempt: true,
  },
  {
    from: 'DISPATCHED',
    to: 'RESCHEDULED',
    actors: ['AGENT', 'MANAGER'],
    needs: 'date',
  },
  { from: 'DISPATCHED', to: 'CANCELLED', actors: ['MANAGER'], needs: 'reason' },

  {
    from: 'UNRESPONSIVE',
    to: 'RESCHEDULED',
    actors: ['AGENT', 'MANAGER'],
    needs: 'date',
  },
  { from: 'UNRESPONSIVE', to: 'DISPATCHED', actors: ['AGENT'] },
  {
    from: 'UNRESPONSIVE',
    to: 'CANCELLED',
    actors: ['MANAGER'],
    needs: 'reason',
  },
  {
    from: 'UNRESPONSIVE',
    to: 'PLACED',
    actors: ['MANAGER'],
    clearsAgent: true,
  },
  {
    from: 'UNRESPONSIVE',
    to: 'CONFIRMED',
    actors: ['MANAGER'],
    clearsAgent: true,
  },

  { from: 'RESCHEDULED', to: 'DISPATCHED', actors: ['AGENT'] },
  { from: 'RESCHEDULED', to: 'ASSIGNED', actors: ['MANAGER'], needs: 'agent' },
  {
    from: 'RESCHEDULED',
    to: 'CANCELLED',
    actors: ['MANAGER'],
    needs: 'reason',
  },
];

const key = (from: string, to: string) => `${from}>${to}`;

describe('order state machine (docs/ORDER_LIFECYCLE.md)', () => {
  it('has exactly the transitions the doc lists, no more and no fewer', () => {
    const inCode = TRANSITIONS.map((r) => key(r.from, r.to)).sort();
    const inDoc = EXPECTED.map((r) => key(r.from, r.to)).sort();
    expect(inCode).toEqual(inDoc);
  });

  it('lists each from/to pair once, so findTransition cannot hide a duplicate', () => {
    const keys = TRANSITIONS.map((r) => key(r.from, r.to));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(EXPECTED)(
    '$from to $to: who, what it needs and its side flags match the doc',
    (expected) => {
      const rule = findTransition(expected.from, expected.to);
      expect(rule).toBeDefined();
      expect([...(rule?.actors ?? [])].sort()).toEqual(expected.actors);
      expect(rule?.needs).toBe(expected.needs);
      expect(rule?.differentAgent ?? false).toBe(
        expected.differentAgent ?? false,
      );
      expect(rule?.countsAttempt ?? false).toBe(
        expected.countsAttempt ?? false,
      );
      expect(rule?.clearsAgent ?? false).toBe(expected.clearsAgent ?? false);
    },
  );

  it('rejects every pair that is not listed (all 64 combinations are checked)', () => {
    const allowed = new Set(EXPECTED.map((r) => key(r.from, r.to)));
    let rejected = 0;
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        if (allowed.has(key(from, to))) {
          expect(findTransition(from, to)).toBeDefined();
        } else {
          expect(findTransition(from, to)).toBeUndefined();
          rejected += 1;
        }
      }
    }
    expect(rejected).toBe(STATUSES.length ** 2 - EXPECTED.length);
  });

  it('never leaves a final status', () => {
    for (const from of FINAL) {
      for (const to of STATUSES) {
        expect(findTransition(from, to)).toBeUndefined();
      }
    }
  });

  it('lets only the manager cancel, with a reason, from every non-final status', () => {
    const nonFinal = STATUSES.filter((s) => !FINAL.includes(s));
    expect(nonFinal).toHaveLength(6);
    for (const from of nonFinal) {
      const rule = findTransition(from, 'CANCELLED');
      expect(rule?.actors).toEqual(['MANAGER']);
      expect(rule?.needs).toBe('reason');
    }
  });

  it('lets only an agent deliver, and only from DISPATCHED, with a payment', () => {
    const into = TRANSITIONS.filter((r) => r.to === 'DELIVERED');
    expect(into).toHaveLength(1);
    expect(into[0]).toMatchObject({
      from: 'DISPATCHED',
      actors: ['AGENT'],
      needs: 'payment',
    });
    expect(TRANSITIONS.filter((r) => r.needs === 'payment')).toHaveLength(1);
  });

  it('counts an attempt only when an order becomes UNRESPONSIVE from PLACED, ASSIGNED or DISPATCHED', () => {
    const counted = TRANSITIONS.filter((r) => r.countsAttempt).map((r) =>
      key(r.from, r.to),
    );
    expect(counted.sort()).toEqual(
      [
        'PLACED>UNRESPONSIVE',
        'ASSIGNED>UNRESPONSIVE',
        'DISPATCHED>UNRESPONSIVE',
      ].sort(),
    );
  });

  it('keeps the agent-only moves out of the manager, so a manager cannot dispatch', () => {
    for (const to of ['DISPATCHED', 'DELIVERED'] as const) {
      for (const rule of TRANSITIONS.filter((r) => r.to === to)) {
        expect(rule.actors).not.toContain('MANAGER');
      }
    }
  });

  it('requires a different agent only for ASSIGNED to ASSIGNED (D33)', () => {
    const different = TRANSITIONS.filter((r) => r.differentAgent);
    expect(different).toHaveLength(1);
    expect(different[0]).toMatchObject({ from: 'ASSIGNED', to: 'ASSIGNED' });
    expect(
      findTransition('RESCHEDULED', 'ASSIGNED')?.differentAgent,
    ).toBeUndefined();
  });

  it('releases the agent only when the manager sends an UNRESPONSIVE order back (D32)', () => {
    const clears = TRANSITIONS.filter((r) => r.clearsAgent).map((r) =>
      key(r.from, r.to),
    );
    expect(clears.sort()).toEqual([
      'UNRESPONSIVE>CONFIRMED',
      'UNRESPONSIVE>PLACED',
    ]);
  });
});
