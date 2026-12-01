# Brand files

- `oadl-logo-original.jpg`: the logo exactly as the developer sent it (2026-12-01, 1132 x 1600, light grey background).
- `oadl-logo.png`: the same artwork cropped to its edges with the grey background made white. The drawing is not redesigned.

Company: Opembe Aura Distributors Limited (OADL). Tagline: "Offering Solutions" (D44).

The app icons are made from this logo on a white background:
- Portal: `apps/portal/public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (logo kept inside the 80% safe circle) and `apple-touch-icon.png`.
- Storefront: `apps/storefront/src/app/icon.png` and `apple-icon.png` (Next.js adds the link tags from these file names).

Sources checked 2026-12-01: MDN "Define your app icons" and web.dev "Adaptive icon support in PWAs with maskable icons".

Known limits: the logo is wide and detailed, so at tab or home-screen size the words are small. A simpler square mark would read better; that is a design decision for the client (not requested yet). Brand colours are not provided (Q18).
