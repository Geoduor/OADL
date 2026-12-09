import type { OrderStatus } from './types.js';

// Words people read instead of the database codes (PLACED -> Placed).
export const STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: 'Placed',
  CONFIRMED: 'Confirmed',
  ASSIGNED: 'Assigned',
  DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered',
  UNRESPONSIVE: 'Unresponsive',
  RESCHEDULED: 'Rescheduled',
  CANCELLED: 'Cancelled',
};

export function statusLabel(status: string): string {
  return (STATUS_LABEL as Record<string, string>)[status] ?? status;
}

export function methodLabel(method: string): string {
  if (method === 'MPESA') return 'M-Pesa';
  if (method === 'CASH') return 'Cash';
  return method;
}
