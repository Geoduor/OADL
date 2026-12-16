import { ApiError } from './api.js';
import { formatKes } from './format.js';
import { friendlyActionError } from './errors.js';

// D69 cash hand-over: what the API returns for one agent.
export interface CashBalance {
  collectedKes: number;
  expensesKes: number;
  sentKes: number;
  waitingConfirmKes: number;
  heldKes: number;
  heldFromEarlierDaysKes: number;
  today: { collectedKes: number; expensesKes: number; sentKes: number };
}

export interface CashExpense {
  id: string;
  amountKes: number;
  reason: string;
  spentOn: string;
  createdAt: string;
}

export interface CashHandover {
  id: string;
  amountKes: number;
  mpesaCode: string | null;
  createdAt: string;
  confirmedAt: string | null;
}

export interface AgentCash extends CashBalance {
  countFrom: string | null;
  day: string;
  sendBy: string;
  expenses: CashExpense[];
  handovers: CashHandover[];
}

export interface ManagerCash {
  countFrom: string | null;
  day: string;
  sendBy: string;
  agents: (CashBalance & { agentUserId: string; agentName: string })[];
  waitingConfirm: (CashHandover & { agentUserId: string; agentName: string })[];
  expenses: (CashExpense & { agentUserId: string; agentName: string })[];
}

// Whole shillings typed by the agent: digits only, commas and spaces allowed.
export function parseKes(text: string): number | null {
  const cleaned = text.replace(/[\s,]/g, '');
  if (!/^\d{1,7}$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return value >= 1 && value <= 1_000_000 ? value : null;
}

// The one API refusal worth explaining in the agent's words.
export function cashActionError(caught: unknown): string {
  if (
    caught instanceof ApiError &&
    caught.status === 400 &&
    typeof caught.body === 'object' &&
    caught.body !== null &&
    (caught.body as { code?: unknown }).code === 'MORE_THAN_HELD'
  ) {
    const held = (caught.body as { heldKes?: unknown }).heldKes;
    return typeof held === 'number'
      ? `That is more than you hold now (${formatKes(held)}).`
      : 'That is more than you hold now.';
  }
  return friendlyActionError(caught);
}

// The line at the top of the agent's cash screen.
export function cashHeadline(cash: CashBalance, sendBy: string): string {
  if (cash.heldFromEarlierDaysKes > 0) {
    return `${formatKes(cash.heldFromEarlierDaysKes)} from earlier days is still with you. Please send it now.`;
  }
  if (cash.heldKes > 0) {
    return `Record today's expenses, then send ${formatKes(cash.heldKes)} by M-Pesa before ${sendBy}.`;
  }
  return 'Nothing to send. All the money you collected is accounted for.';
}
