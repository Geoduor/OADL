import { agentAccessUntil } from './customer-access.js';

describe('agentAccessUntil', () => {
  it('is 7 days after delivery', () => {
    expect(agentAccessUntil('2027-03-03T12:00:00.000Z')).toBe(
      '2027-03-10T12:00:00.000Z',
    );
  });
});
