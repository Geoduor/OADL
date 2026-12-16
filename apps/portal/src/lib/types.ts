// What the API sends. Written by hand for now; the shared package
// (packages/shared) will hold these once it exists.
// TODO(confirm): keep in step with the API selects in apps/api/src/orders.

export type Role = 'MANAGER' | 'AGENT';

export interface SessionUser {
  id: string;
  name: string;
  role: Role;
}

export const ORDER_STATUSES = [
  'PLACED',
  'CONFIRMED',
  'ASSIGNED',
  'DISPATCHED',
  'DELIVERED',
  'UNRESPONSIVE',
  'RESCHEDULED',
  'CANCELLED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface ManagerOrderRow {
  id: string;
  orderNo: string;
  status: OrderStatus;
  customerName: string;
  customerPhone: string;
  location: string;
  totalKes: number;
  scheduledDate: string | null;
  attemptCount: number;
  // D68, D70: why the agent could not deliver, and whether the order waits on
  // the manager's decision.
  lastFailureReason: string | null;
  needsManagerSince: string | null;
  needsManagerWhy: string | null;
  firstAttemptAt: string | null;
  createdAt: string;
  county: { id: string; name: string };
  assignedAgent: { userId: string; displayName: string } | null;
  paidKes: number;
  paymentMismatch: boolean | null;
  // Other open orders with the same customer phone (information only).
  otherOpenOrders: number;
}

// Other orders from the same phone, on the manager's order page.
export interface SamePhoneSummary {
  openOrders: {
    id: string;
    orderNo: string;
    status: OrderStatus;
    createdAt: string;
  }[];
  delivered: number;
  cancelled: number;
  unresponsiveTimes: number;
}

// GET /manager/reports/campaigns: orders per ad (UTM tags, US-8).
// Deliveries per agent (GET /manager/reports/agents). Counts only.
export interface AgentReport {
  from: string;
  to: string;
  rows: {
    agentId: string;
    agentName: string;
    active: boolean;
    assigned: number;
    delivered: number;
    unresponsive: number;
    rescheduled: number;
    cancelled: number;
    deliveredRate: number | null;
    openNow: number;
  }[];
}

export interface CampaignReport {
  from: string;
  to: string;
  rows: {
    key: string;
    utmSource: string | null;
    utmCampaign: string | null;
    manager: boolean;
    orders: number;
    delivered: number;
    cancelled: number;
    open: number;
    deliveredRate: number | null;
    collectedKes: number;
  }[];
}

export interface ManagerOrderList {
  total: number;
  orders: ManagerOrderRow[];
}

export interface County {
  id: string;
  name: string;
}

export interface PendingRegistration {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
}

export interface AgentView {
  userId: string;
  displayName: string;
  phone: string;
  status: string;
  active: boolean;
  // The agent's `SYSTEM:` tab in the Google Sheet (D58), or null.
  sheetTabId: number | null;
  // Off duty: auto-assign skips them (D59).
  onDuty: boolean;
  counties: County[];
}

export interface ManagerOrderDetail extends ManagerOrderRow {
  // Null for orders made before tracking existed (D49).
  trackingToken: string | null;
  source: string;
  notes: string | null;
  deliveredAt: string | null;
  samePhone: SamePhoneSummary;
  items: {
    quantity: number;
    lineTotalKes: number;
    product: { name: string };
  }[];
  payments: {
    method: 'CASH' | 'MPESA';
    amountKes: number;
    createdAt: string;
    agent: { displayName: string } | null;
  }[];
  // Returns after delivery (D67).
  returns: OrderReturnRow[];
  history: {
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    reason: string | null;
    failureReason: string | null;
    createdAt: string;
    agent: { displayName: string } | null;
    changedBy: { name: string; role: Role } | null;
  }[];
}

export type ReturnReason = 'DAMAGED' | 'WRONG_PRODUCT' | 'EXPIRED';
export type ReturnOutcome = 'REPLACEMENT' | 'REFUND';

export interface OrderReturnRow {
  id: string;
  reason: ReturnReason;
  outcome: ReturnOutcome;
  refundKes: number | null;
  mpesaCode: string | null;
  reportedAt: string;
  note: string;
  createdAt: string;
  recordedBy: { name: string };
}

export interface StockShortfall {
  productName: string;
  needed: number;
  available: number;
}

// The manager's view of a product (GET /manager/products): hidden products
// and hidden bundles too. The "was" price is not shown until Q25 is answered.
export interface ManagerProduct {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  prices: { quantity: number; priceKes: number; active: boolean }[];
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  prices: {
    quantity: number;
    priceKes: number;
    compareAtPriceKes: number | null;
  }[];
}

export interface AgentOrder {
  id: string;
  orderNo: string;
  status: OrderStatus;
  customerName: string;
  customerPhone: string;
  location: string;
  totalKes: number;
  scheduledDate: string | null;
  attemptCount: number;
  // D68, D70: the last failed-delivery reason, and since when the order waits
  // on the manager (null when it does not).
  lastFailureReason: string | null;
  needsManagerSince: string | null;
  createdAt: string;
  // Set once delivered. The agent can open a delivered order for 7 days (D66).
  deliveredAt: string | null;
  county: { name: string };
  items: {
    quantity: number;
    lineTotalKes: number;
    product: { name: string };
  }[];
}

export interface StockRow {
  productId: string;
  productName: string;
  onHand: number;
  reserved: number;
  available: number;
  needsAttention: boolean;
}

export interface StockOverviewAgent {
  agentUserId: string;
  agentName: string;
  active: boolean;
  products: StockRow[];
}

export type StockMovementType =
  'ISSUE' | 'DELIVERY' | 'RETURN_TO_STORE' | 'ADJUSTMENT';

export interface StockMovementRow {
  type: StockMovementType;
  quantity: number;
  note: string | null;
  createdAt: string;
  product: { name: string };
  agent: { displayName: string };
  order: { orderNo: string } | null;
  createdBy: { name: string } | null;
}

export interface PaymentsSummary {
  from: string | null;
  to: string | null;
  agents: {
    agentUserId: string;
    agentName: string;
    cashKes: number;
    mpesaKes: number;
    totalKes: number;
    payments: number;
  }[];
  totals: {
    cashKes: number;
    mpesaKes: number;
    totalKes: number;
    payments: number;
  };
}

export type HistoryRange = 'today' | 'week' | 'month' | 'all';

export interface AgentOverview {
  date: string;
  onDuty: boolean;
  deliveredToday: number;
  collectedTodayKes: number;
  open: {
    total: number;
    assigned: number;
    dispatched: number;
    rescheduled: number;
    unresponsive: number;
  };
  completedToday: { done: number; of: number };
}

export interface AgentHistory {
  range: HistoryRange;
  count: number;
  collectedKes: number;
  deliveries: {
    id: string;
    orderNo: string;
    // Set while the agent can still open the order (7 days, D66).
    openOrderId: string | null;
    county: string;
    deliveredAt: string;
    method: 'CASH' | 'MPESA';
    amountKes: number;
    orderTotalKes: number;
    items: { productName: string; quantity: number }[];
  }[];
}

export type NotificationType =
  | 'ORDER_PLACED'
  | 'ORDER_ASSIGNED'
  | 'ORDER_RELEASED'
  | 'ORDER_STATUS_CHANGED'
  | 'STOCK_SHORT';

// GET /notifications (apps/api/src/notifications). Text carries the order
// number and county only, never customer details.
export interface NotificationRow {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  orderId: string | null;
  readAt: string | null;
  createdAt: string;
}

// GET /manager/outbox (apps/api/src/outbox). Never carries customer details.
export interface OutboxRow {
  id: string;
  type: string;
  status: 'PENDING' | 'FAILED';
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  createdAt: string;
  order: { id: string; orderNo: string } | null;
}
