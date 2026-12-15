import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { WhatsAppButton } from '../../../components/WhatsAppButton';
import { TrackingLink } from '../../../components/TrackingLink';
import { copy } from '../../../lib/copy';
import { isOrderNo } from '../../../lib/order-number';
import { isTrackingToken, trackingPath } from '../../../lib/tracking';

export const metadata: Metadata = {
  title: copy.thanksHeading,
  robots: { index: false },
  // The tracking token may be in the address (?t=), so send no Referer.
  referrer: 'no-referrer',
};

// The page shows only the number from the address. There is no public order
// lookup, because that would expose customer details. The tracking link is
// built from the token in ?t= and never looked up here; a bad value is ignored.
export default async function ConfirmationPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNo: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const { orderNo } = await params;
  if (!isOrderNo(orderNo)) notFound();
  const { t } = await searchParams;
  const siteUrl = (
    process.env['NEXT_PUBLIC_SITE_URL'] || 'http://localhost:3001'
  ).replace(/\/+$/, '');
  const trackingUrl = isTrackingToken(t)
    ? `${siteUrl}${trackingPath(t)}`
    : null;

  return (
    <>
      <div className="mt-6 flex size-12 items-center justify-center bg-grey-200">
        <svg
          aria-hidden="true"
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </div>
      <h1 className="-mt-2">{copy.thanksHeading}</h1>
      <div className="card">
        <p className="muted">{copy.orderNumber}</p>
        <p className="orderno">{orderNo}</p>
        <p>{copy.whatNext}</p>
        <p className="muted">{copy.keepNumber}</p>
      </div>
      {trackingUrl ? <TrackingLink url={trackingUrl} /> : null}
      <WhatsAppButton message={`Hello, my order number is ${orderNo}.`} />
      <p>
        <Link href="/">{copy.backToShop}</Link>
      </p>
    </>
  );
}
