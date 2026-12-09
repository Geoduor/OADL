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
6. Tap a card. Does the page open inside the Facebook in-app browser
   (a Facebook bar at the top, not Chrome or Safari)?
   Pass: the page opens inside Facebook, fully styled, and you can scroll
   it with no sideways scrolling.
   Result (Android): ____  Result (iPhone): ____
7. Tap the home card's product, then go back. Do both pages load, and
   does the back button stay inside the Facebook browser?
   Result (Android): ____  Result (iPhone): ____

## C. Place an order inside the Facebook browser (Geofry only)
Do this once on Android and once on iPhone, from the product post in
step 5. Use fake details: name "Test Facebook", a phone number you own,
any county, location "Facebook test". Cancel each order in the portal
afterwards, with the reason "Facebook in-app test".

8. Choose a bundle. Pass: the tapped bundle is highlighted and the total
   changes to match it.
   Result (Android): ____  Result (iPhone): ____
9. Fill in the form. Pass: the keyboard is a phone keypad for the phone
   field, the county list opens and scrolls, and no field is hidden
   behind the keyboard.
   Result (Android): ____  Result (iPhone): ____
10. Bot check (Cloudflare Turnstile). Wait a few seconds after the page
    loads. Pass: the check completes on its own (or after one tap) and
    "Place order" becomes active. If "Place order" stays grey or the
    check keeps spinning, write down exactly what you see: this is the
    biggest risk for orders from Facebook ads.
    Result (Android): ____  Result (iPhone): ____
11. Tap "Place order" once. Pass: the button reads "Placing your
    order…", then the page "Thank you, we have received your order"
    shows an order number.
    Result (Android): ____  Result (iPhone): ____
    Order numbers (to cancel afterwards): ____ / ____
12. In the portal, open each order. Pass: it is there once, with the
    fake details exactly as typed.
    Result: ____

## D. Confirmation page and tracking link
13. On the confirmation page, tap "Copy link". Pass: either "Link copied"
    shows, or "Could not copy. Press and hold the link above to copy it."
    shows and pressing and holding the link lets you copy it. Some in-app
    browsers block copying; the second message is the expected fallback,
    not a failure. Paste it into a note and check it is the full address,
    starting with https://oadl.co.ke/track/.
    Result (Android): ____  Result (iPhone): ____
14. Tap "Track your order". Pass: the tracking page shows the same order
    number and "We have received your order." (or a later status if the
    manager has already moved it).
    Result (Android): ____  Result (iPhone): ____
15. Open the copied link in Chrome or Safari, outside Facebook. Pass:
    the same tracking page shows.
    Result (Android): ____  Result (iPhone): ____

## E. WhatsApp button (wa.me)
The "Talk to us on WhatsApp" button only shows once the manager's
WhatsApp number is set on the server (`NEXT_PUBLIC_WHATSAPP_NUMBER`, Q9).
If you cannot see it, write "not shown" and skip this section.

16. On the product page, tap "Talk to us on WhatsApp". Pass: WhatsApp
    opens (or asks to open) a chat with the company number, with the
    message "Hello, I have a question about PROSTGUARD." ready to send.
    Do not send it.
    Result (Android): ____  Result (iPhone): ____
17. Repeat from the confirmation page. Pass: the ready message is
    "Hello, my order number is <the order number>."
    Result (Android): ____  Result (iPhone): ____

## F. Phone (tel:) links
18. The storefront has no phone-number links today (customers reach the
    company through WhatsApp), so US-9's tel: check does not apply here.
    Write "not applicable" unless a phone link has been added since.
    Result: ____

## G. No reliance on browser storage, no duplicate orders
The order form keeps its one-time order key in memory, not in browser
storage (`apps/storefront/src/lib/order-payload.ts`), so a browser that
blocks storage must still work. Do these on one device only, with one
extra order each (cancel them afterwards).

19. Double tap "Place order" quickly. Pass: exactly ONE order appears in
    the portal.
    Result: ____
20. Turn on airplane mode, tap "Place order", read the message, turn
    airplane mode off and tap "Place order" again. Pass: while offline
    the page says "Could not reach the server. Check your connection and
    try again.", and after the retry there is ONE order.
    Result: ____
21. Fill in the form, then reload the page before submitting. Expected:
    the form is empty again, and placing the order then works normally.
    (A reload starts a new form, so ordering again after a reload makes a
    new order. That is expected, not a failure.)
    Result: ____

## H. Summary
| Section | Android | iPhone |
|---|---|---|
| A. Link preview | ____ | ____ |
| B. Open from a post | ____ | ____ |
| C. Place an order | ____ | ____ |
| D. Confirmation and tracking | ____ | ____ |
| E. WhatsApp | ____ | ____ |
| F. Phone links | not applicable | not applicable |
| G. Storage and duplicates | ____ | ____ |

Tested by: ____  Date: ____
Orders cancelled in the portal (numbers): ____

Send any FAIL to Geofry with a screenshot (fake data only) and the
device, system and Facebook app versions above. Until every row passes
on both phones, US-9 stays UNVERIFIED in `docs/REQUIREMENTS.md`.
