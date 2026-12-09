import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { WhatsAppButton } from '../../../components/WhatsAppButton';
import { ApiError, getTrackedOrder } from '../../../lib/api';
import { copy } from '../../../lib/copy';
import {
  isTrackingToken,
  statusMessage,
  TRACKING_STEPS,
  trackingStep,
} from '../../../lib/tracking';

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
      <h1 className="mt-6">{copy.trackHeading}</h1>
      <div className="card">
        <p className="muted">{copy.orderNumber}</p>
        <p className="orderno">{order.orderNo}</p>
        <p className="muted">{copy.trackStatus}</p>
        <p className="text-lg font-bold">{statusMessage(order.status)}</p>
      </div>
      <TrackingSteps status={order.status} />
      <WhatsAppButton message={`Hello, my order number is ${order.orderNo}.`} />
      <p>
        <Link href="/">{copy.backToShop}</Link>
      </p>
    </>
  );
}

// The order's progress as four numbered steps: done steps are black, the
// current one grey, the rest outlined. Off-path statuses show no steps.
function TrackingSteps({ status }: { status: string }) {
  const current = trackingStep(status);
  if (current === null) return null;
  return (
    <ol className="m-0 grid list-none gap-4 p-0">
      {TRACKING_STEPS.map((step, index) => {
        const mark =
          index < current
            ? 'bg-ink text-paper'
            : index === current
              ? 'bg-grey-200 font-extrabold'
              : 'border-[1.5px] border-grey-400 text-grey-600';
        return (
          <li
            key={step}
            className="flex items-center gap-3.5"
            aria-current={index === current ? 'step' : undefined}
          >
            <span
              className={`flex size-7 shrink-0 items-center justify-center text-sm font-bold ${mark}`}
            >
              {index + 1}
            </span>
            <span
              className={
                index === current
                  ? 'font-extrabold'
                  : index > current
                    ? 'text-grey-600'
                    : ''
              }
            >
              {statusMessage(step)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
