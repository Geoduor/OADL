import Link from 'next/link';
import { getProducts } from '../lib/api';
import { copy } from '../lib/copy';
import { formatKes } from '../lib/format';
import { safeImage } from '../lib/image';

// Not prerendered at build time, so building never needs the API. The data
// is still cached for a minute (see lib/api.ts).
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const products = await getProducts();
  return (
    <>
      <h1 className="mt-4">{copy.homeHeading}</h1>
      {products.length === 0 && <p className="muted">{copy.homeEmpty}</p>}
      <ul className="products">
        {products.map((product, index) => {
          const lowest = Math.min(...product.prices.map((p) => p.priceKes));
          const image = safeImage(product.imageUrl);
          return (
            <li key={product.id}>
              <Link
                href={`/products/${product.slug}`}
                className="card min-h-24 content-center no-underline"
              >
                {image && (
                  // A plain image: the address comes from our own catalogue.
                  // The empty alt is deliberate: the product name follows
                  // as the link text, so a screen reader would say it twice.
                  // oxlint-disable-next-line nextjs/no-img-element
                  <img
                    className="aspect-[4/3] w-full bg-white object-contain"
                    src={image}
                    alt=""
                    width={1200}
                    height={900}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    fetchPriority={index === 0 ? 'high' : 'auto'}
                  />
                )}
                <span className="text-2xl font-extrabold [font-stretch:115%]">
                  {product.name}
                </span>
                {Number.isFinite(lowest) && (
                  <span className="text-[1.05rem]">
                    {copy.from} <strong>{formatKes(lowest)}</strong>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
