# Facebook in-app browser test plan (US-9)

**Status: UNVERIFIED.** Nothing here has been run in a real Facebook
in-app browser yet. Record what you see; do not assume.

Sources read (checked on 7 December 2026):
- Sharing Debugger: https://developers.facebook.com/tools/debug/
- Link Sharing FAQ: https://developers.facebook.com/docs/sharing/webmasters/faq
- Basic link title/image: https://developers.facebook.com/docs/sharing/webmasters/getting-started/basic-link

Rules: use fake details only. Never use a real customer's name, phone
number or address. Only Geofry submits an order, because it creates a
real order on the live site. He cancels it in the portal afterwards.

Devices: Android phone (model/Android version: ____),
iPhone (model/iOS version: ____). Facebook app version: ____.

## A. Link preview (Sharing Debugger)
You need to be logged in to Facebook to use the Debugger.

1. Open the Sharing Debugger, enter https://oadl.co.ke/ and click Debug.
   Expected (read from the live page with curl): title "Order online,
   pay on delivery", a description, site name "OADL", and an image of
   1200x630 px (PNG).
   Pass: all of these appear and the image renders.
   Result: PASS / FAIL. What I saw: ____
2. Repeat for https://oadl.co.ke/products/prostguard.
   Expected (read with curl): title "PROSTGUARD", a description, and NO
   image, because the product has no image yet (Q14).
   Pass: title and description appear, with no image. A missing image
   is expected, not a failure.
   Result: PASS / FAIL. What I saw: ____
3. In the Debugger results for both links, check that the URL and image
   shown are full addresses starting with https://oadl.co.ke.
   Result: PASS / FAIL. What I saw: ____
4. If a preview looks old after a change, re-scrape it in the Debugger
   and note what changed: ____

## B. Open from a Facebook post (Android, then iPhone)
5. Post BOTH links (home and product) as two separate posts with the
   audience set to "Only me". Compare the two preview cards in Feed.
   Result (Android): ____  Result (iPhone): ____
6. Tap a card. Does the page open inside the Facebook in-app browser?
   Result