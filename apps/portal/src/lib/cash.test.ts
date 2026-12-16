import { ApiError } from './api.js';
import {
  cashActionError,
  cashHeadline,
  parseKes,
  type CashBalance,
} from './cash.js';

const balance = (over: Partial<CashBalance>): CashBalance => ({
  collectedKes: 0,
  expensesKes: 0,
  sentKes: 0,
  waitingConfirmKes: 0,
  heldKes: 0,
  heldFromEarlierDaysKes: 0,
  today: { collectedKes: 0, expensesKes: 0, sentKes: 0 },
  ...over,
});

describe('parseKes', () => {
  it('reads whole shillings with commas or spaces', () => {
    expect(parseKes('4,500')).toBe(4500);
    expect(parseKes(' 12 000 ')).toBe(12000);
  });

  it.each(['', '0', '12.5', '-5', 'abc', '1000001'])('refuses %j', (text) => {
    expect(parseKes(text)).toBeNull();
  });
});

describe('cashActionError', () => {
  it('says how much the agent holds when the amount is too big', () => {
    const error = new ApiError(400, 'x', {
      code: 'MORE_THAN_HELD',
      heldKes: 4700,
    });
    expect(cashActionError(error)).toBe(
      'That is more than you hold now (KES 4,700).',
    );
  });

  it('falls back to the plain action message', () => {
    expect(cashActionError(new ApiError(400, 'x', {}))).toMatch(
      /did not go through/,
    );
  });
});

describe('cashHeadline', () => {
  it('asks for money from earlier days first', () => {
    expect(
      cashHeadline(
        balance({ heldKes: 9000, heldFromEarlierDaysKes: 7000 }),
        '21:00',
      ),
    ).toBe(
      'KES 7,000 from earlier days is still with you. Please send it now.',
    );
  });

  it("reminds the agent of tonight's send", () => {
    expect(cashHeadline(balance({ heldKes: 4700 }), '21:00')).toBe(
      "Record today's expenses, then send KES 4,700 by M-Pesa before 21:00.",
    );
  });

  it('says when nothing is held', () => {
    expect(cashHeadline(balance({}), '21:00')).toMatch(/Nothing to send/);
  });
});
