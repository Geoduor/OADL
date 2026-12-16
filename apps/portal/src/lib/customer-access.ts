// D66: an agent can open a delivered order, with the customer's details, for
// 7 days after delivery. The API enforces it; this only shows the date.
export const AGENT_DAYS_AFTER_DELIVERY = 7;

export function agentAccessUntil(deliveredAt: string): string {
  return new Date(
    new Date(deliveredAt).getTime() + AGENT_DAYS_AFTER_DELIVERY * 86_400_000,
  ).toISOString();
}
