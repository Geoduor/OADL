# Brand files

- `oadl-logo-original.jpg`: the logo exactly as the developer sent it (2026-12-01, 1132 x 1600, light grey background).
- `oadl-logo.png`: the same artwork cropped to its edges with the grey background made white. The drawing is not redesigned.

Company: Opembe Aura Distributors Limited (OADL). Tagline: "Offering Solutions" (D44).

The app icons are made from this logo on a white background:
- Portal: `apps/portal/public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (logo kept inside the 80% safe circle) and `apple-touch-icon.png`.
- Storefront: `apps/storefront/src/app/icon.png` and `apple-icon.png` (Next.js adds the link tags from these file names).

Sources checked 2026-12-01: MDN "Define your app icons" and web.dev "Adaptive icon support in PWAs with maskable icons".

The logo also appears on screen (2026-12-02), on a white plate because it is black artwork and would vanish on the dark theme: the storefront header (`apps/storefront/src/app/layout.tsx`), and in the portal the top bar, sign-in and registration pages (`apps/portal/src/components/BrandLogo.tsx`). Both apps keep a 480 px wide copy in `src/assets/oadl-logo.png`.

Known limits: the logo is wide and detailed, so at tab or home-screen size the words are small. A simpler square mark would read better; that is a design decision for the client (not requested yet). Brand colours are not provided (Q18).
