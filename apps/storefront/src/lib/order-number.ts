// Order numbers are OADL-YYMMDD-#### (apps/api/src/orders/order-number.ts).
// The thank-you page prints the number from its own address, so it accepts
// only this exact shape: otherwise anyone could put their own text on the
// shop's domain, such as a link whose "order number" tells customers where
// to send money (security review L2). Keep this in step with the API if the
// format ever changes.
const ORDER_NO = /^OADL-\d{6}-\d{4}$/;

export function isOrderNo(value: string): boolean {
  return ORDER_NO.test(value);
}
