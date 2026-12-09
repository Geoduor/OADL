import { buildSms, type SmsOrderFacts } from './sms-messages.js';

const facts: SmsOrderFacts = {
  orderNo: 'OADL-TEST-1',
  customerName: 'Test Customer',
  customerPhone: '+254700000001',
  countyName: 'Testcounty',
  location: 'Test estate, house 5',
  totalKes: 5500,
  items: [{ name: 'Testproduct', quantity: 2 }],
  agentName: 'Test Agent',
  agentPhone: '+254700000002',
  collectedKes: 5500,
  paymentMethod: 'MPESA',
  deliveredAt: new Date('2026-12-09T21:30:00Z'),
};

describe('buildSms', () => {
  it('order received: number, items, total, pay on delivery', () => {
    expect(buildSms('ORDER_RECEIVED', facts)).toBe(
      'OADL: We received your order OADL-TEST-1: 2 x Testproduct. Total KES 5500, pay on delivery. We will call you to confirm.',
    );
  });

  it('dispatched: shows the agent name and phone', () => {
    expect(buildSms('ORDER_DISPATCHED', facts)).toBe(
      'OADL: Your order OADL-TEST-1 is on its way. Agent Test Agent +254700000002. Pay KES 5500 on delivery.',
    );
  });

  it('delivered: a receipt dated on the Nairobi calendar', () => {
    // 21:30 UTC on the 9th is 00:30 on the 10th in Nairobi (UTC+3).
    expect(buildSms('ORDER_DELIVERED', facts)).toBe(
      'OADL RECEIPT: Order OADL-TEST-1 DELIVERED 10/12/2026. Items: 2 x Testproduct. Paid KES 5500 by M-PESA. Delivered by Test Agent. Thank you!',
    );
  });

  it('delivered by cash says cash', () => {
    expect(
      buildSms('ORDER_DELIVERED', { ...facts, paymentMethod: 'CASH' }),
    ).toContain('Paid KES 5500 by cash.');
  });

  it('agent assigned: carries the customer details (D56)', () => {
    expect(buildSms('AGENT_ASSIGNED', facts)).toBe(
      'OADL: New order OADL-TEST-1. Customer Test Customer +254700000001. Testcounty, Test estate, house 5. Items: 2 x Testproduct. Collect KES 5500.',
    );
  });

  it('cleans customer-typed text and caps a very long location', () => {
    const text = buildSms('AGENT_ASSIGNED', {
      ...facts,
      customerName: 'Wanjiru “W”',
      location: 'x'.repeat(200),
    });
    expect(text).toContain('Customer Wanjiru ?W?');
    expect(text).not.toContain('x'.repeat(81));
    expect(/^[\x20-\x7e\n]*$/.test(text)).toBe(true);
  });

  it('refuses to build a message with a missing part', () => {
    const { agentName: _a, ...noAgent } = facts;
    expect(() => buildSms('ORDER_DISPATCHED', noAgent)).toThrow('agent name');
  });
});
