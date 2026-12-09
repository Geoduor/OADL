import { agentOptionLabel, dutyLabel, offDutyWarning } from './duty.js';

describe('duty status text', () => {
  it('names the two states', () => {
    expect(dutyLabel(true)).toBe('On duty');
    expect(dutyLabel(false)).toBe('Off duty');
  });

  it('marks agents in the assign list', () => {
    expect(agentOptionLabel('Amy', true, true)).toBe(
      'Amy (covers this county)',
    );
    expect(agentOptionLabel('Amy', true, false)).toBe(
      'Amy (covers this county, off duty)',
    );
    expect(agentOptionLabel('Bo', false, false)).toBe('Bo (off duty)');
    expect(agentOptionLabel('Bo', false, true)).toBe('Bo');
  });

  it('warns before assigning an off-duty agent', () => {
    expect(offDutyWarning('Amy')).toBe(
      'Amy is off duty. You can still assign this order, but tell them first.',
    );
  });
});
