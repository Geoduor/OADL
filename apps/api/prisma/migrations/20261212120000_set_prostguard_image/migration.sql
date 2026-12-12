-- PROSTGUARD product photo (2026-12-12). The file is served by the storefront
-- from apps/storefront/public/products/prostguard.jpg. Only fills an empty
-- image address, so it never overwrites one set later. Data only: no schema
-- change, nothing deleted.
UPDATE "products"
SET "imageUrl" = '/products/prostguard.jpg'
WHERE "slug" = 'prostguard' AND "imageUrl" IS NULL;
