import Link from 'next/link';
import { getProducts } from '../lib/api';
import { copy } from '../lib/copy';
import { formatKes } from '../lib/format';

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
        {products.map((product) => {
          const lowest = Math.min(...product.prices.map((p) => p.priceKes));
          return (
            <li key={product.id}>
              <Link
                href={`/products/${product.slug}`}
                className="card min-h-24 content-center no-underline"
              >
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
