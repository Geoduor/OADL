// Duty status words (D59). Off duty: auto-assign skips the agent; the manager
// can still assign by hand, with a warning.

export function dutyLabel(onDuty: boolean): string {
  return onDuty ? 'On duty' : 'Off duty';
}

// The agent's name in the manager's "Assign to agent" list.
export function agentOptionLabel(
  name: string,
  covers: boolean,
  onDuty: boolean,
): string {
  const notes = [
    covers ? 'covers this county' : null,
    onDuty ? null : 'off duty',
  ].filter((note): note is string => note !== null);
  return notes.length > 0 ? `${name} (${notes.join(', ')})` : name;
}

// Shown when the manager picks an off-duty agent by hand.
export function offDutyWarning(name: string): string {
  return `${name} is off duty. You can still assign this order, but tell them first.`;
}
