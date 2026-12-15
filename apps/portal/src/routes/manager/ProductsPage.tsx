import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../../lib/api.js';
import {
  bundleLabel,
  bundlesOnSale,
  isValidSlug,
  nextBundleQuantity,
  parseBundleQuantity,
  parsePriceKes,
  slugFromName,
} from '../../lib/catalogue.js';
import { formatKes } from '../../lib/format.js';
import type { ManagerProduct } from '../../lib/types.js';

function messageOf(caught: unknown): string {
  return caught instanceof Error ? caught.message : 'Something went wrong';
}

// Which form is open. Only one at a time, so the screen stays short on a
// phone.
type Editor =
  | { kind: 'new' }
  | { kind: 'rename'; productId: string }
  | { kind: 'bundle'; productId: string; existing: boolean };

// Manager: products and bundle prices (US-17). A new product starts hidden;
// the manager adds its bundles, then shows it on the shop. Orders keep the
// price they were placed at, so a change only affects new orders. The server
// enforces every rule (a shown product keeps at least one bundle on sale).
export function ProductsPage() {
  const [products, setProducts] = useState<ManagerProduct[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [onSale, setOnSale] = useState(true);

  const load = useCallback(async () => {
    try {
      setProducts(await api<ManagerProduct[]>('/manager/products'));
      setError(null);
    } catch (caught) {
      setError(messageOf(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function open(next: Editor, fields: Partial<Record<string, string>> = {}) {
    setEditor(next);
    setName(fields['name'] ?? '');
    setSlug(fields['slug'] ?? '');
    setSlugEdited(false);
    setQuantity(fields['quantity'] ?? '');
    setPrice(fields['price'] ?? '');
    setOnSale(fields['onSale'] !== 'false');
    setError(null);
  }

  // Replaces one product in the list with the server's answer.
  function replace(updated: ManagerProduct) {
    setProducts((current) =>
      current
        ? current.map((product) =>
            product.id === updated.id ? updated : product,
          )
        : current,
    );
  }

  async function send(run: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await run();
      setEditor(null);
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!editor) return;
    if (editor.kind === 'new') {
      if (name.trim().length < 2) {
        setError('Enter the product name.');
        return;
      }
      if (!isValidSlug(slug)) {
        setError(
          'Web address: 2 to 60 lower-case letters, digits and hyphens, e.g. sea-moss.',
        );
        return;
      }
      void send(async () => {
        await api<ManagerProduct>('/manager/products', {
          method: 'POST',
          body: { name: name.trim(), slug },
        });
        await load();
      });
      return;
    }
    if (editor.kind === 'rename') {
      if (name.trim().length < 2) {
        setError('Enter the product name.');
        return;
      }
      void send(async () => {
        replace(
          await api<ManagerProduct>(`/manager/products/${editor.productId}`, {
            method: 'PATCH',
            body: { name: name.trim() },
          }),
        );
      });
      return;
    }
    const size = parseBundleQuantity(quantity);
    if (size === null) {
      setError('Bundle size: a whole number of items from 1 to 50.');
      return;
    }
    const priceKes = parsePriceKes(price);
    if (priceKes === null) {
      setError('Price: whole shillings, more than zero.');
      return;
    }
    void send(async () => {
      replace(
        await api<ManagerProduct>(
          `/manager/products/${editor.productId}/prices/${size}`,
          { method: 'PUT', body: { priceKes, active: onSale } },
        ),
      );
    });
  }

  function toggleShown(product: ManagerProduct) {
    void send(async () => {
      replace(
        await api<ManagerProduct>(`/manager/products/${product.id}`, {
          method: 'PATCH',
          body: { active: !product.active },
        }),
      );
    });
  }

  const editing = (productId: string) =>
    editor && editor.kind !== 'new' && editor.productId === productId
      ? editor
      : null;

  return (
    <section>
      <h1>Products</h1>
      <p className="page-intro">
        Products and bundle prices on the shop. A price change only affects new
        orders; the shop shows changes within about a minute.
      </p>
      {error && !editor && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!products && !error && <p className="status">Loading…</p>}

      {editor?.kind !== 'new' && (
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={() => open({ kind: 'new' })}
          >
            New product
          </button>
        </div>
      )}

      {editor?.kind === 'new' && (
        <form className="item editor" onSubmit={submit}>
          <strong>New product</strong>
          <label className="field">
            Name
            <input
              required
              maxLength={80}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (!slugEdited) setSlug(slugFromName(event.target.value));
              }}
            />
          </label>
          <label className="field">
            Web address (shop link: /products/{slug || '…'})
            <input
              required
              maxLength={60}
              value={slug}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              onChange={(event) => {
                setSlug(event.target.value);
                setSlugEdited(true);
              }}
            />
          </label>
          <p className="muted">
            The web address cannot be changed later, because ads and shared
            links point at it. The product starts hidden: add its bundles, then
            show it on the shop.
          </p>
          <FormError error={error} />
          <FormButtons busy={busy} onCancel={() => setEditor(null)} />
        </form>
      )}

      {products && products.length === 0 && (
        <p className="muted">No products yet.</p>
      )}
      <ul className="list">
        {(products ?? []).map((product) => {
          const current = editing(product.id);
          return (
            <li key={product.id} className="item">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong className="text-lg">{product.name}</strong>
                <span className={`badge ${product.active ? 'delivered' : ''}`}>
                  {product.active ? 'On the shop' : 'Hidden'}
                </span>
              </div>
              <div className="text-sm text-grey-600">
                /products/{product.slug}
              </div>

              {product.prices.length === 0 ? (
                <p className="muted">No bundles yet.</p>
              ) : (
                <ul className="plain mt-2 border-t border-grey-100 pt-1">
                  {product.prices.map((bundle) => (
                    <li key={bundle.quantity} className="fact items-center">
                      <span>
                        {bundleLabel(bundle.quantity)}
                        {!bundle.active && (
                          <span className="badge ml-2">Hidden</span>
                        )}
                      </span>
                      <span className="flex items-center gap-2">
                        {formatKes(bundle.priceKes)}
                        <button
                          type="button"
                          className="link"
                          aria-label={`Edit ${bundleLabel(bundle.quantity)} of ${product.name}`}
                          onClick={() =>
                            open(
                              {
                                kind: 'bundle',
                                productId: product.id,
                                existing: true,
                              },
                              {
                                quantity: String(bundle.quantity),
                                price: String(bundle.priceKes),
                                onSale: String(bundle.active),
                              },
                            )
                          }
                        >
                          Edit
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {current?.kind === 'rename' && (
                <form className="editor" onSubmit={submit}>
                  <label className="field">
                    Name
                    <input
                      required
                      maxLength={80}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </label>
                  <FormError error={error} />
                  <FormButtons busy={busy} onCancel={() => setEditor(null)} />
                </form>
              )}

              {current?.kind === 'bundle' && (
                <form className="editor" onSubmit={submit}>
                  <strong>
                    {current.existing
                      ? `Edit ${bundleLabel(Number(quantity))}`
                      : 'Add a bundle'}
                  </strong>
                  {!current.existing && (
                    <label className="field">
                      Bundle size (items)
                      <input
                        required
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={50}
                        step={1}
                        value={quantity}
                        onChange={(event) => setQuantity(event.target.value)}
                      />
                    </label>
                  )}
                  <label className="field">
                    Price for the bundle (KES)
                    <input
                      required
                      inputMode="numeric"
                      value={price}
                      onChange={(event) => setPrice(event.target.value)}
                    />
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={onSale}
                      onChange={(event) => setOnSale(event.target.checked)}
                    />
                    On sale (customers can choose it)
                  </label>
                  <FormError error={error} />
                  <FormButtons busy={busy} onCancel={() => setEditor(null)} />
                </form>
              )}

              {!current && (
                <div className="actions wrap mt-2">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      open(
                        {
                          kind: 'bundle',
                          productId: product.id,
                          existing: false,
                        },
                        {
                          quantity: String(nextBundleQuantity(product.prices)),
                        },
                      )
                    }
                  >
                    Add bundle
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      open(
                        { kind: 'rename', productId: product.id },
                        { name: product.name },
                      )
                    }
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className={product.active ? 'secondary' : 'primary'}
                    disabled={
                      busy ||
                      (!product.active && bundlesOnSale(product.prices) === 0)
                    }
                    title={
                      !product.active && bundlesOnSale(product.prices) === 0
                        ? 'Add a bundle on sale first'
                        : undefined
                    }
                    onClick={() => toggleShown(product)}
                  >
                    {product.active ? 'Hide from shop' : 'Show on shop'}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function FormError({ error }: { error: string | null }) {
  return error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : null;
}

function FormButtons({
  busy,
  onCancel,
}: {
  busy: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="actions">
      <button type="submit" className="primary" disabled={busy}>
        {busy ? 'Saving…' : 'Save'}
      </button>
      <button type="button" className="link" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
