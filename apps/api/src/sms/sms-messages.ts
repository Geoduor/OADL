import { toGsm7 } from './gsm.js';

// The four customer and agent SMS texts (docs/OPEN_QUESTIONS.md D54, D56).
// TODO(confirm): the wording is a draft; the client has not approved it.
// Pure functions: no database, easy to test. The text is built at send time
// and is never stored or logged (it holds personal data, AGENTS.md section 6).

export type SmsKind =
  'ORDER_RECEIVED' | 'ORDER_DISPATCHED' | 'ORDER_DELIVERED' | 'AGENT_ASSIGNED';

export interface SmsOrderFacts {
  orderNo: string;
  customerName: string;
  // E.164
  customerPhone: string;
  countyName: string;
  location: string;
  totalKes: number;
  items: { name: string; quantity: number }[];
  agentName?: string;
  // E.164
  agentPhone?: string;
  collectedKes?: number;
  paymentMethod?: 'CASH' | 'MPESA';
  deliveredAt?: Date;
}

const MAX_NAME = 40;
const MAX_LOCATION = 80;

function clip(text: string, max: number): string {
  const clean = toGsm7(text);
  return clean.length > max ? `${clean.slice(0, max - 1)}.` : clean;
}

function itemsText(items: SmsOrderFacts['items']): string {
  return items
    .map((i) => `${i.quantity} x ${clip(i.name, MAX_NAME)}`)
    .join(', ');
}

// dd/mm/yyyy on the Nairobi calendar.
function nairobiDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

function need<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Missing ${what} for the SMS`);
  return value;
}

export function buildSms(kind: SmsKind, o: SmsOrderFacts): string {
  let text: string;
  switch (kind) {
    case 'ORDER_RECEIVED':
      text =
        `OADL: We received your order ${o.orderNo}: ${itemsText(o.items)}. ` +
        `Total KES ${o.totalKes}, pay on delivery. We will call you to confirm.`;
      break;
    case 'ORDER_DISPATCHED':
      text =
        `OADL: Your order ${o.orderNo} is on its way. ` +
        `Agent ${clip(need(o.agentName, 'agent name'), MAX_NAME)} ` +
        `${need(o.agentPhone, 'agent phone')}. Pay KES ${o.totalKes} on delivery.`;
      break;
    case 'ORDER_DELIVERED':
      text =
        `OADL RECEIPT: Order ${o.orderNo} DELIVERED ` +
        `${nairobiDate(need(o.deliveredAt, 'delivery date'))}. ` +
        `Items: ${itemsText(o.items)}. ` +
        `Paid KES ${need(o.collectedKes, 'amount')} by ` +
        `${o.paymentMethod === 'MPESA' ? 'M-PESA' : 'cash'}. ` +
        `Delivered by ${clip(need(o.agentName, 'agent name'), MAX_NAME)}. Thank you!`;
      break;
    case 'AGENT_ASSIGNED':
      text =
        `OADL: New order ${o.orderNo}. Customer ${clip(o.customerName, MAX_NAME)} ` +
        `${o.customerPhone}. ${clip(o.countyName, MAX_NAME)}, ` +
        `${clip(o.location, MAX_LOCATION)}. Items: ${itemsText(o.items)}. ` +
        `Collect KES ${o.totalKes}.`;
      break;
  }
  return toGsm7(text);
}
