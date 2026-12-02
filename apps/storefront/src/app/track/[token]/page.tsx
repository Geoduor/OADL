import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { WhatsAppButton } from '../../../components/WhatsAppButton';
import { ApiError, getTrackedOrder } from '../../../lib/api';
import { copy } from '../../../lib/copy';
import { isTrackingToken, statusMessage } from '../../../lib/tracking';

export const dynamic = 'force-dynamic';

// The token is in the address, so keep it out of search results and out of the
// Referer header of anything the page links to.
export const metadata: Metadata = {
  title: copy.trackHeading,
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

// Shows the order number and the status. Nothing else comes from the API.
export default async function TrackPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!isTrackingToken(token)) notFound();

  let order;
  try {
    order = await getTrackedOrder(token);
  } catch (caught) {
    if (!(caught instanceof ApiError) && !(caught instanceof TypeError)) {
      throw caught;
    }
    return (
      <>
        <h1>{copy.trackHeading}</h1>
        <p role="alert">{copy.trackUnavailable}</p>
      </>
    );
  }
  if (!order) notFound();

  return (
    <>
      <h1>{copy.trackHeading}</h1>
      <div className="card">
        <p className="muted">{copy.orderNumber}</p>
        <p className="orderno">{order.orderNo}</p>
        <p className="muted">{copy.trackStatus}</p>
        <p>{statusMessage(order.status)}</p>
      </div>
      <WhatsAppButton message={`Hello, my order number is ${order.orderNo}.`} />
      <p>
        <Link href="/">{copy.backToShop}</Link>
      </p>
    </>
  );
}
