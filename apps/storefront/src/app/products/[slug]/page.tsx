import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { OrderForm } from '../../../components/OrderForm';
import { WhatsAppButton } from '../../../components/WhatsAppButton';
import { getCounties, getProduct } from '../../../lib/api';
import { copy } from '../../../lib/copy';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

// Only show an image address that is safe to load.
function safeImage(url: string | null): string | null {
  return url && (url.startsWith('https://') || url.startsWith('/'))
    ? url
    : null;
}

// Facebook reads these tags from the server HTML (docs: generateMetadata).
// The same fetch is reused by the page below (Next.js memoises it).
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return {};
  const description = product.description ?? copy.siteDescription;
  const image = safeImage(product.imageUrl);
  return {
    title: product.name,
    description,
    openGraph: {
      type: 'website',
      title: product.name,
      description,
      url: `/products/${product.slug}`,
      locale: 'en_KE',
      ...(image ? { images: [{ url: image, alt: product.name }] } : {}),
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, counties] = await Promise.all([
    getProduct(slug),
    getCounties(),
  ]);
  if (!product) notFound();
  const image = safeImage(product.imageUrl);

  return (
    <>
      <h1 className="mt-5 text-[2.1rem] leading-[0.95] [overflow-wrap:anywhere] [font-stretch:125%]">
        {product.name}
      </h1>
      {image ? (
        // A plain image: the address comes from our own catalogue.
        // oxlint-disable-next-line nextjs/no-img-element
        <img
          className="hero aspect-[4/3] bg-grey-100 object-contain"
          src={image}
          alt={product.name}
          width={1200}
          height={900}
          fetchPriority="high"
        />
      ) : (
        // No photo yet (the client will send them, Q14, D57): the product
        // name set large on grey stands in, so the page never looks broken.
        <div
          aria-hidden="true"
          className="flex aspect-[4/3] items-end bg-grey-100 p-5"
        >
          <span className="text-[1.9rem] leading-[0.95] font-black text-grey-400 [overflow-wrap:anywhere] [font-stretch:125%]">
            {product.name}
          </span>
        </div>
      )}
      {product.description && (
        <p className="text-[1.05rem] leading-relaxed">{product.description}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <span className="pill filled">{copy.payOnDeliveryShort}</span>
        <span className="pill">{copy.weCallYou}</span>
      </div>
      <OrderForm product={product} counties={counties} />
      <WhatsAppButton
        message={`Hello, I have a question about ${product.name}.`}
      />
    </>
  );
}
