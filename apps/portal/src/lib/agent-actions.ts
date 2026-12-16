import { failureOptionsFor } from './failed-delivery.js';
import type { OrderStatus } from './types.js';

// Which buttons an agent sees per status. Display hint only: the server
// checks every move against the state machine and the order's owner
// (apps/api/src/orders/order-transitions.ts, agent rows). Keep in step.

export interface AgentAction {
  key: string;
  label: string;
  to: 'DISPATCHED' | 'DELIVERED' | 'UNRESPONSIVE' | 'RESCHEDULED';
  // 'failure': the agent picks a reason (D68), which sets the real target
  // (UNRESPONSIVE or RESCHEDULED) and whether a date or note is needed.
  needs?: 'date' | 'payment' | 'failure';
}

const dispatch: AgentAction = {
  key: 'dispatch',
  label: 'Dispatched',
  to: 'DISPATCHED',
};
const deliver: AgentAction = {
  key: 'deliver',
  label: 'Delivered',
  to: 'DELIVERED',
  needs: 'payment',
};
const failed: AgentAction = {
  key: 'failed',
  label: 'Could not deliver',
  to: 'UNRESPONSIVE',
  needs: 'failure',
};

// `withManager`: the order waits on the manager's decision (D68, D70). The
// agent can only record a delivery if the customer pays after all.
export function agentActionsFor(
  status: OrderStatus,
  withManager = false,
): AgentAction[] {
  if (withManager) {
    return status === 'DISPATCHED' ? [deliver] : [];
  }
  const actions = (() => {
    switch (status) {
      case 'ASSIGNED':
        return [dispatch, failed];
      case 'DISPATCHED':
        return [deliver, failed];
      case 'UNRESPONSIVE':
        return [dispatch, failed];
      case 'RESCHEDULED':
        return [dispatch];
      default:
        return [];
    }
  })();
  return actions.filter(
    (action) =>
      action.needs !== 'failure' || failureOptionsFor(status).length > 0,
  );
}
