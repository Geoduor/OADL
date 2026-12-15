import type { SheetCell } from './sheets-api.js';

// One order as a row of the `SYSTEM:` tabs, columns A to I
// (docs/INTEGRATIONS.md, "Layout the system writes to", D51 and D52). Pure: no
// database, no network. The cells hold personal data: never log them.

// Column B. The order statuses are written as they are (D52). REASSIGNED marks
// the row in the tab of an agent the order was taken from (D58); it has no
// colour rule on the tabs.
export type SheetStatus =
  | 'ASSIGNED'
  | 'DISPATCHED'
  | 'RESCHEDULED'
  | 'UNRESPONSIVE'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REASSIGNED';

export interface SheetOrderFacts {
  orderNo: string;
  // A date-only value (Order.scheduledDate), or null.
  scheduledDate: Date | null;
  customerName: string;
  // E.164
  customerPhone: string;
  items: { name: string; quantity: number }[];
  totalKes: number;
  countyName: string;
  location: string;
}

export function buildSheetRow(
  order: SheetOrderFacts,
  status: SheetStatus,
  now: Date,
): SheetCell[] {
  return [
    order.orderNo, // A Order ID
    status, // B Status
    // C Delivery date: the scheduled date. Blank when none is set (developer,
    // 2026-12-09). TODO(confirm): Q1, what the date column means.
    order.scheduledDate ? dateOnly(order.scheduledDate) : '',
    plainText(order.customerName), // D
    localPhone(order.customerPhone), // E, with the leading 0
    plainText(order.items.map((i) => `${i.quantity} ${i.name}`).join(' + ')), // F
    order.totalKes, // G Amount (KES), a number
    plainText(`${order.countyName}, ${order.location}`), // H county and free text
    nairobiDateTime(now), // I Last updated
  ];
}

// Text typed by customers or the manager (columns D, F, H). The cells are
// written with valueInputOption RAW, so Google Sheets stores them as text and
// never runs them. But if the sheet is downloaded as CSV and opened in Excel,
// text that starts with = + - @ (or a tab or carriage return) is read as a
// formula, for example =HYPERLINK(...). A leading apostrophe keeps it text
// there; it shows in the sheet only for these rare cells (security review L4).
export function plainText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

// +2547XXXXXXXX -> 07XXXXXXXX, as the agents write phones today.
export function localPhone(e164: string): string {
  return e164.startsWith('+254') ? `0${e164.slice(4)}` : e164;
}

// DD/MM/YYYY of a date-only value. Prisma returns a @db.Date as midnight UTC,
// so the UTC parts are the calendar date (no time zone shift).
export function dateOnly(date: Date): string {
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getUTCFullYear()}`;
}

// DD/MM/YYYY HH:mm in Africa/Nairobi.
export function nairobiDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`;
}
