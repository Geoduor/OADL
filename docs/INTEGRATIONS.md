# Integrations

Status: Draft v0.1, 2026-11-15. **Rule:** before implementing any integration below, read the provider's current official documentation. Rates, limits, approval steps and API behaviour have not been verified here.

## 1. Google Sheets (Phase 1, one-way: database to sheet)

**Sheet:** "OADL-AGENTS SHEET ORDERS" (ID in the `GOOGLE_SHEET_ID` variable, not in code). Verified tabs on 2026-11-15:

| Tab title | `sheetId` |
|---|---|
| Tab A: an agent's name plus `-NAIROBI` | 0 |
| Tab B: an agent's name plus `-COAST` | 237653016 |
| Tab C: an agent's name plus `-KSM & OTHERS` | 1797378097 |

(The real tab titles start with the agent's own name. Names are left out of this public repository on purpose; read them from the sheet itself.)

Tabs are linked to agents by **`sheetId`** (`Agent.sheetTabId`), never by title.

### Access
Either a Google **service account** shared on the sheet as Editor (signed in with a key or Render OIDC), or the **Apps Script bridge** below, which runs as the sheet's owner. The settings live in environment variables.

### Current layout (from screenshots; there is no header row)

| Column | Content today | Notes |
|---|---|---|
| A | Date | Meaning unconfirmed (Q1). Formats are inconsistent (`13/112026` seen) |
| B | Client name | |
| C | Phone | Leading 0 is lost (9 digits); one value has 8 digits |
| D | Product with quantity as text, e.g. `1 PROSTGUARD` | Typos exist (`PROATGUARD`) |
| E | Amount (KES) | |
| F | Location (free text) | |
| G | Status text, green when `DELIVERED` | Legend in row 1: DELIVERED (green), UNRESPONSIVE (red), RESCHEDULED (cyan). The legend sits in B1:D1 on one tab and C1:E1 on the others |

### Layout the system writes to (decided 2026-12-07, D51 and D52)

The agents' current tabs (above) are **not changed** and are never written to. On 2026-12-07 one new tab per agent was added to the live sheet, titled `SYSTEM: ` plus the old tab's title (sheet ids 1001, 1002, 1003, mapped to agents by id, never by title). Row 1 is a frozen header; the system writes from row 2.

| Column | Header | Content |
|---|---|---|
| A | Order ID | the `orderNo`; the only key used to find a row |
| B | Status | `ASSIGNED`, `DISPATCHED`, `RESCHEDULED`, `UNRESPONSIVE`, `DELIVERED` or `CANCELLED`; `REASSIGNED` in the tab of an agent the order was taken from (D58) |
| C | Delivery date | `DD/MM/YYYY`, scheduled date (working assumption for Q1), plain text; blank until a date is set (D58) |
| D | Customer name | |
| E | Phone | local format with the leading 0, plain text |
| F | Products | `{quantity} {PRODUCT NAME}` joined with ` + ` |
| G | Amount (KES) | integer |
| H | Location | county and the customer's free text |
| I | Last updated | `DD/MM/YYYY HH:mm` in Africa/Nairobi, plain text |

Columns A, C, E and I are formatted as plain text on the tabs. **Observed on 2026-12-07:** writing `01/12/2026` into an unformatted cell turned it into the number for 12 January, and phone numbers lose their leading 0. The handler must therefore write these values as text. Google's `ValueInputOption` reference (read 2026-12-07, [link](https://developers.google.com/workspace/sheets/api/reference/rest/v4/ValueInputOption)): `RAW` stores what is sent as typed, without parsing; `USER_ENTERED` parses it as if typed in the Sheets interface, so text may become numbers or dates. **Use `RAW`.** TODO(confirm): check on a real write that a string such as `0700000001` stays text in a text-formatted cell.

Status colours come from conditional formatting already set on the tabs (DELIVERED green, UNRESPONSIVE red, RESCHEDULED cyan, CANCELLED grey), not from the writes. The tabs carry a warning-only protection; once the service account exists, lock them to it (agents then cannot edit by hand, Q20).

### Service account setup (steps for the developer; read from Google's page on 2026-12-07)

Source: [Create access credentials](https://developers.google.com/workspace/guides/create-credentials). The page does not cover creating a Google Cloud project or enabling the Sheets API; it links to separate pages for those ("Create a Google Cloud project", "Enable Google Workspace APIs"), which were **not read**. Read them first.

1. In a Google Cloud project (create one if needed) enable the Google Sheets API.
2. IAM & Admin, Service Accounts, **Create service account**. Choose a name (the generated ID cannot be changed later). Skip the optional project roles: roles do not give access to Workspace files. Click Done and note the service account's email address.
3. Give the API a way to sign in as the service account. Either:
   - **Render OIDC (preferred, no key to keep).** Needs a Render Pro workspace. Render signs each service in through Google's Workload Identity Federation and writes a short-lived credential file itself; the API reads it through Application Default Credentials. Source: [Managed Auth with OpenID Connect](https://render.com/docs/oidc), Google Cloud tab (read 2026-12-16). In the Google Cloud project: enable the IAM, Security Token Service and IAM Service Account Credentials APIs; create a workload identity pool and an OIDC provider whose issuer is `https://oidc.render.com/<workspace id>` with `google.subject=assertion.sub`, limited to the API service (attribute condition on the service id at the end of `sub`, which Render formats as `workspace:…:environment:…:service:srv-…`); grant that pool `roles/iam.workloadIdentityUser` on the service account. Then set `GCP_WORKLOAD_IDENTITY_PROVIDER` (the provider's full name, `projects/<number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>`) and `GCP_SERVICE_ACCOUNT_EMAIL` on the API service. Render sets `GOOGLE_APPLICATION_CREDENTIALS` during the deploy; do not set it by hand.
   - **JSON key.** Open the service account, Keys tab, **Add key**, **Create new key**, **JSON**. The file downloads once and cannot be downloaded again. It is a secret: never commit it, never paste it in chat or a screenshot. Google Cloud organizations created recently block key creation by default (`iam.disableServiceAccountKeyCreation`); use OIDC there instead of loosening that policy.
4. Share the sheet with the service account's email as **Editor**, as you would with a person. Untick "Notify people", because a service account has no inbox.
5. Put the sheet's id (the part of the sheet's address between `/d/` and `/edit`) in the API's environment as `GOOGLE_SHEET_ID`, and, with a key, the key's JSON (or base64 of it) as `GOOGLE_SERVICE_ACCOUNT_JSON`, in Render's settings only. The API logs which sign-in it uses at the first sync ("Google Sheet sync is on (…)"); with OIDC set but no credential file it logs why the sync stays off.
6. In the portal, **Agents**, **Sheet tab**: enter each agent's tab number (the number after `gid=` in the tab's address, for example 1001). An agent with no tab gets a failed item on the Sync screen for each order, with "Try again" once the tab is linked.
7. After the sync works, lock the three `SYSTEM:` tabs so that only the service account (and the owner) can edit them.

### Apps Script bridge (no Google Cloud project, no paid Render plan; added 2026-12-16)

A third way in, for when neither a key nor Render OIDC is available (Google blocked key creation on Geofry's organization, and OIDC needs a paid Render workspace). A small Apps Script, `docs/sheet-bridge/Code.gs`, is pasted into the orders sheet and deployed as a web app by someone with edit access to the sheet. It runs as that person, so no service account and no sharing are needed. The API posts each read or write to the web app's address with a shared secret (`apps/api/src/sheets/apps-script-api.ts`); the script refuses anything without it and only ever touches the sheet it lives in.

Sources (read 2026-12-16): [Web Apps](https://developers.google.com/apps-script/guides/web) (`doPost(e)`, `e.postData.contents`; the page does not say request headers reach the script, so the secret travels in the body), [Content Service](https://developers.google.com/apps-script/guides/content) (answers are redirected once to `script.googleusercontent.com`; the API follows redirects), [web app manifest](https://developers.google.com/apps-script/manifest/web-app-api-executable) (`USER_DEPLOYING`, `ANYONE_ANONYMOUS`), [Properties Service](https://developers.google.com/apps-script/guides/properties) (Project Settings, Script Properties), [Lock](https://developers.google.com/apps-script/reference/lock/lock) and [Quotas](https://developers.google.com/apps-script/guides/services/quotas) (consumer accounts: 6 minutes per run, 30 runs at the same time per user).

1. Open the orders sheet as its owner or an editor who will keep access. **Extensions**, **Apps Script**. Replace everything in `Code.gs` with `docs/sheet-bridge/Code.gs` and save.
2. Make a secret of 32 or more random characters on your own computer, for example `openssl rand -hex 24`. Never paste it in a chat, an issue or a screenshot. In the script editor: **Project Settings** (gear icon), **Script Properties**, **Add script property**, Property `OADL_SECRET`, Value the secret, **Save script properties**.
3. **Deploy**, **New deployment**, gear next to "Select type", **Web app**. Execute as: **Me**. Who has access: **Anyone**. **Deploy**. Google asks you to allow the script to see and edit your spreadsheets; it may warn that the app is not verified, because it is your own unpublished script. Copy the **Web app URL**, which ends in `/exec` (the `/dev` address is for testing and only works when signed in).
4. Open that URL in a browser. It should show `{"ok":true,"result":"OADL sheet bridge is running"}`. That page sends no sheet data.
5. On the API service in Render set `GOOGLE_SHEET_SCRIPT_URL` (the `/exec` address), `GOOGLE_SHEET_SCRIPT_SECRET` (the same secret) and `GOOGLE_SHEET_ID`. The API only accepts an `https://script.google.com/.../exec` address and a secret of 32 or more characters. The log then says "Google Sheet sync is on (Apps Script web app)". The `GCP_*` variables can be removed; if they stay, the web app is still used.
6. Link each agent to their tab in the portal, as in step 6 above.
7. To lock the `SYSTEM:` tabs, leave edit rights to the person who deployed the script (and the owner).

Changing the script later: edit `Code.gs`, then **Deploy**, **Manage deployments**, edit the deployment and pick **New version**, so the address stays the same (not checked against Google's page). A new deployment gets a new address, which then has to go into `GOOGLE_SHEET_SCRIPT_URL`.

How it behaves: the script holds a script lock while it works and answers "busy" after 20 seconds, which the outbox retries. Text cells are set to the Plain text format (`@`) before they are written, so phones keep their leading 0 and dates stay text, like `RAW` in the Sheets API; numbers (column G) are written as numbers. Column A is read as shown (`getDisplayValues`), with trailing blanks dropped. Errors carry only a code (`bad_request`, not retried; `forbidden`, `wrong_sheet`, `not_set_up`, `busy`, `error`, retried), never cell contents; details stay in the script's Executions log. TODO(confirm): whether a value starting with an apostrophe (the CSV guard in `sheet-row.ts`) keeps the apostrophe in a Plain text cell; check on the first real write. `apps/api/src/sheets/sheet-bridge-script.spec.ts` runs `Code.gs` against a fake sheet; it does not prove Google's behaviour.

Risk to know: anyone with both the address and the secret could write rows into the `SYSTEM:` tabs and read their Order IDs. Keep the secret only in Render and in the script's properties. To cut access at once, change `OADL_SECRET` in the script (and then in Render), or archive the deployment.

### Sync rules
1. Upsert: find the row by Order ID in column A of the assigned agent's `SYSTEM:` tab; update it if found, otherwise append. Never rely on row position, so sorting or inserting rows is safe.
2. On every later status change, update column B, I and any changed fields.
3. On reassignment, the order is written into the new agent's tab. The row in the old agent's tab is **kept, with Status `REASSIGNED`** (D58, 2026-12-09); the same happens when the manager takes an order back from an agent (D32). Rows are never deleted.
4. Handlers are idempotent and retried by the outbox (D43); failures show on the manager's Sync screen.
5. Respect the Sheets API quotas (check the current limits); batch writes where possible.
6. The sync **never reads** sheet edits back into the database.

### Implemented (2026-12-09, `apps/api/src/sheets`, D58)

- **When:** `OrderStatusService.change` queues a `SHEET_UPSERT_ORDER` outbox item, in the same transaction, for every change of an order that has or had an agent. The payload holds at most the id of the agent the order was taken from. Orders that never reached an agent are not written. Nothing is queued while the sync is off.
- **What it writes:** the handler reads the order's current state when it runs, so a late or repeated item still writes the truth. It marks the previous agent's row `REASSIGNED` if that tab has one (unless the order has come back to them), then upserts the current agent's row.
- **Calls, by `sheetId` only:** `spreadsheets.get` with `fields=sheets.properties(sheetId,sheetType,gridProperties)` (does the tab exist, how many rows); `values:batchGetByDataFilter` on column A from row 2 (find the Order ID); `values:batchUpdateByDataFilter` with `RAW` for columns A to I of one row; and `spreadsheets:batchUpdate` with `appendDimension` (100 rows) when the tab is full, because the docs do not say a value write grows the grid. A new order goes below the last filled Order ID.
- **Quota:** an item makes 3 or 4 calls, plus 3 when it also marks a previous agent's row. Against 60 reads and 60 writes per minute for the service account, that is roughly 20 items a minute, far above today's volume.
- **One writer:** the outbox worker runs items one at a time in one API process (D43), so two new orders cannot pick the same empty row. Revisit with several API instances.
- **Errors:** a 400 is not retried (shown on the Sync screen at once); anything else (429, 5xx, network, sign-in) is retried by the outbox (Q38). Error text holds only the HTTP status, never the response body, which could echo customer details. An agent with no tab linked, or a tab id the sheet does not have, fails at once with a plain message. TODO(confirm): the status Google returns when the sheet is not shared with the service account (403 or 404) is not documented; it is retried.
- **Tests:** `apps/api/src/sheets/*.spec.ts` (row layout, config, writer, request shapes) and `apps/api/test/sheet-sync.e2e-spec.ts` (real database, in-memory sheet in place of Google). Not yet tested against the real sheet: do one test order on staging and check the row, the leading 0 of the phone and the text date.

### Privacy
The sheet holds customer names and phones. Restrict who it is shared with and keep the service account the only automated writer.

## 2. SMS to customer on dispatch (Phase 1)

- Implement behind a `SmsProvider` interface (`send(to, template, params)`) so the provider can change without touching business code.
- Provider, pricing, sender name registration and delivery reports for Kenya: **UNVERIFIED** (Q6). Candidate named in discussion: Africa's Talking. Compare with at least one other provider before deciding.
- Template (draft wording for client approval): order number, agent first name, a short "your order is on the way" line, no health claims. Wording and language to be approved by the client.
- SMS failure never blocks dispatch; it is retried and logged (`SmsLog`).

## 3. WhatsApp (Phase 1: click-to-chat only)

The storefront "Talk to us" button opens `https://wa.me/<manager number without +>?text=<url-encoded message>` with a pre-filled message (product and page link). Number from `MANAGER_WHATSAPP_NUMBER` (Q9). Orders agreed over WhatsApp are entered by the manager with "create order on behalf of customer".
Automated WhatsApp notifications are Phase 3 and need the provider's business API approval, which is unverified.

## 4. In-app notifications (Phase 1)

WebSocket gateway for live pop-ups plus a stored `Notification` list. On reconnect, the client fetches unread notifications.

**Built (N2, 2026-12-10):** `wss://<api>/live` with the plain `ws` library ([NestJS adapter docs](https://docs.nestjs.com/websockets/adapter), read 2026-12-10). The session cookie of the upgrade request signs the connection in (`WsAuthenticator` from `@nestjs/authentication`); a handshake from another site is refused unless its origin is in `CORS_ORIGINS`. The server only sends: each new unread notification of the user, with the same fields as `GET /notifications`. Sessions are checked again every minute and pinged every 30 seconds. Render facts ([Render WebSockets](https://render.com/docs/websocket), read 2026-12-10): web services accept inbound WebSockets with no maximum duration, connections close when an instance is replaced (every deploy), and reconnects may reach another instance. Render's [rewrite page](https://render.com/docs/redirects-rewrites) does not say whether a static-site rewrite passes WebSockets: **UNVERIFIED**, see the staging check in `DEPLOYMENT.md`.

## 5. Web Push (Phase 2)

Service worker plus push subscriptions so agents are notified when the app is closed. Platform support, especially on iPhone, must be checked against current documentation (Q11).

## 6. Payments (Phase 3)

Phase 1 records on-delivery payments only. For online M-Pesa, the Safaricom Daraja API is the expected route, but how a paybill settling into Family Bank is onboarded is **UNVERIFIED**. The company's finance contact should confirm with Safaricom or the bank before design. Build the payment layer behind an interface. A possible reconciliation idea (use the order number as the paybill account number) depends on what the paybill setup allows.

## 7. Distance-based assignment (Phase 2)

Needs customer coordinates (map pin) or a geocoding service. Provider, cost and Kenya coverage are **UNVERIFIED**. Phase 1 assigns by county.

## 6. Notification research (2026-11-27)

Verified from the sources linked below unless marked.

- **Web Push needs an active service worker** and works whether or not the app is in the foreground or even loaded; the service worker is started to handle the push (MDN, Push API). A subscription is an endpoint plus encryption keys; the endpoint is a secret capability URL and subscription endpoints need CSRF protection (MDN). In Chrome there is no quota on push messages (MDN).
- **iPhone:** Web Push arrived in iOS and iPadOS 16.4 and works only for web apps **added to the Home Screen**; permission can only be requested in response to a direct user action such as tapping a button (WebKit blog). Agents on iPhone must install the PWA first. Android phones are the common case, but which phones the agents use is still open (Q11).
- **VAPID keys and the server library (verified 2026-11-28):** `web-push` 4.0.0 (npm, MPL-2.0, Node 16 or newer, ESM; modified 2026-11-06). Generate one key pair with `web-push generate-vapid-keys` and reuse it; `sendNotification` takes the subscription, a string payload and options (`TTL` in seconds, default four weeks; `urgency`; `topic`); the subject must be `https:` or `mailto:` and not localhost (Apple Push may reject it with 403 BadJwtToken); a failed send throws with `statusCode`. Sources: [web-push README](https://github.com/web-push-libs/web-push), `npm view web-push`.
- **Subscribing (MDN, PushManager.subscribe):** needs HTTPS and a service worker registration; `userVisibleOnly: true` is required by Chrome and Edge; `applicationServerKey` is the VAPID public key; call it from a user gesture (a button tap). Source: [MDN](https://developer.mozilla.org/docs/Web/API/PushManager/subscribe).
- **Expired devices:** a push service answers 410 Gone for an expired or unsubscribed subscription and the server should delete it ([Pushpad](https://pushpad.xyz/blog/web-push-error-410-the-push-subscription-has-expired-or-the-user-has-unsubscribed)). Treating 404 the same is UNVERIFIED. iOS delivery goes through Apple's push service; allow `*.push.apple.com` (WebKit). Since 2026-12-16 (security review L3) the API accepts only https, port 443, on the browser push services' own hosts: `fcm.googleapis.com` (Chrome and other Chromium browsers, [Chrome](https://developer.chrome.com/blog/web-push-interop-wins)), `push.services.mozilla.com` and its subdomains (Firefox, [autopush](https://autopush.readthedocs.io/en/stable/http.html)), subdomains of `push.apple.com` (Safari, [WebKit](https://webkit.org/?p=12945)) and of `notify.windows.com` (Edge on Windows, [WNS](https://msdn.microsoft.com/en-us/library/mt187203.aspx)); see `push-endpoint.ts`. A phone whose browser uses another push service gets an error when turning on alerts; add its host there after checking the vendor's documentation.
- **Cost of Web Push:** no vendor fee was found in the sources above, but not checked against Google's and Apple's push services' terms (UNVERIFIED).
- **Limit of in-app notifications (Phase 1, D11):** the live pop-up only reaches an agent who has the portal open. An agent with the app closed gets nothing until Web Push exists (Phase 2 in the roadmap). The stored notification list is still the source of truth after reconnecting.
- **Customer SMS (Phase 1, Q6)** is a paid service and needs the owner's approval. One Kenyan vendor's own page lists KES 0.60 per SMS under 5,000 a month and a KES 6,500 one-time sender ID per network; another source (a help page that did not name its provider, so not confirmed to be Africa's Talking) lists a sender ID at KES 7,500 + 16% VAT = KES 8,700. Application takes days (5 to 14 working days quoted). Prices are vendor list prices, UNVERIFIED for OADL; compare providers before choosing.

Sources: [MDN Push API](https://developer.mozilla.org/en/docs/Web/API/Push_API), [WebKit: Web Push for Web Apps on iOS and iPadOS](https://webkit.org/?p=13878), [Celcom Africa bulk SMS pricing](https://celcomafrica.com/bulk-sms-pricing), [sender ID help page](https://help.africastalking.com/en/articles/407085-how-do-i-set-up-my-sender-id-in-kenya-or-uganda).

## SMS provider research (2026-12-02, for Q6, no provider chosen)

Facts below come from each vendor's own page, read on 2026-12-02. Prices and rules change. Re-read the page before signing up. Anything marked UNVERIFIED was not stated on the page or could not be read.

**What every route needs in Kenya**
- A **registered alphanumeric sender ID** for Safaricom. Twilio: "The largest Kenyan network (Safaricom) requires Sender ID registration"; dynamic alphanumeric IDs are not supported on Safaricom; generic names such as INFO or NOTIFY should be avoided.
- Documents (Infobip): the company's certificate of registration (or a trademark certificate) and a **Letter of Authorization** on company letterhead, dated, signed and stamped. The sender name must link to the company. A sender ID cannot be used for both promotional and transactional traffic on Safaricom. Our messages (order received, dispatched) are transactional, so that is the type to register.
- Lead time and one-off fee depend on the provider (below). A vendor blog (Telerivet, Feb 2026, not an official source) says registration goes through a licensed content service provider, Safaricom reviews on set days, and Airtel and Telkom can take 7 to 14 working days. UNVERIFIED against Communications Authority or Safaricom documents.
- Kenya is an opt-in market for promotional messages (Twilio). Order-status messages to a customer who just ordered are not marketing, but whether the order form needs an explicit consent line is UNVERIFIED: ask a lawyer.
- Sending customers' phone numbers to an SMS provider is processing personal data. Whether the company must register with the Office of the Data Protection Commissioner, and what contract it needs with the provider, has **not been researched** (UNVERIFIED).

**Providers read**

| Provider | Price per SMS | One-off sender ID | Notes |
|---|---|---|---|
| Africa's Talking (own pricing page) | Safaricom KES 0.8 (up to 19,999 a month), 0.7, 0.6, 0.4 at higher volumes; Airtel and other telcos KES 0.8 | Safaricom + Airtel together KES 14,100; Safaricom only KES 8,700; Airtel only KES 8,700; Telkom KES 4,500; Equitel KES 9,000 | The page does not label the table as SMS and does not state a minimum top-up or monthly fee. The developer documentation could not be read, so the API details are UNVERIFIED. |
| Celcom Africa (own page) | KES 0.60 under 5,000 a month, 0.50 for 5,000 to 50,000 | KES 6,500 per network, about 5 to 7 business days, no recurring sender ID fee on published plans | REST and webhooks. The entry tier does not list API access. Minimum purchase and credit expiry are not stated. |
| Twilio (own pricing and guidelines pages) | USD 0.3134 per message to Kenya, charged per segment, plus carrier fees that may apply | Registration through the console (about 4 weeks); fee not stated | Much more expensive per message than the two above. Two-way SMS and long codes are not supported in Kenya. |
| Infobip (own documentation) | Not stated | Registration through its portal; "setup fees" exist, amount not stated | Needs the Letter of Authorization described above. |
| AWS End User Messaging (own documentation) | Not read | Sender ID registration in Kenya is for international companies only | Not suitable: the company is a Kenyan one. |

**Rough monthly cost to think with (assumptions, not facts):** at about 2 messages per order, 500 orders a month is 1,000 messages, which is about KES 800 on Africa's Talking's first band or KES 600 on Celcom's, plus the one-off sender ID. The real order volume has not been given.

**What we do not know yet:** which provider the client prefers, the order volume, whether the company will register a sender name such as OADL or its full name, who holds the registration documents, and whether the client approves the cost (Q6).

Sources: [Africa's Talking pricing](https://africastalking.com/pricing), [Celcom Africa bulk SMS Kenya](https://www.celcomafrica.com/bulk-sms-kenya), [Twilio Kenya SMS guidelines](https://www.twilio.com/en-us/guidelines/ke/sms), [Twilio SMS pricing for Kenya](https://www.twilio.com/en-us/sms/pricing/ke), [Infobip Kenya Letter of Authorization guidelines](https://www.infobip.com/docs/essentials/africa-registration/kenya-letter-of-authorization-loa-guidelines.md), [AWS Kenya sender ID registration](https://docs.aws.amazon.com/sms-voice/latest/userguide/registrations-kenya.html), [Telerivet blog on Kenya sender IDs (vendor blog)](https://www.telerivet.com/blog/kenya-sms-sender-id-compliance-safaricom).

## SMS: what is built (2026-12-09, D54, D56)

Code in `apps/api/src/sms`. SMS is queued through the outbox inside the order's transaction and sent by a worker; a failed SMS never fails an order. It is **off** until `SMS_PROVIDER` is set (`docs/DEPLOYMENT.md`), and nothing is queued while it is off, so switching it on never sends old events.

| When | To | Content (draft wording, not approved by the client) |
|---|---|---|
| Storefront order placed | Customer | Order number, items, total, pay on delivery |
| Agent marks Dispatched | Customer | Order number, agent name and phone, amount to pay |
| Agent marks Delivered | Customer | Receipt: order number, date, items, amount and method collected, agent name |
| Manager assigns or reassigns | The new agent | Order number, customer name and phone, county, location, items, amount to collect |

Rules in the code: the outbox row holds the kind (and the agent id) only; the text is built at send time from the order and is never stored or logged; error text holds no phone number or message text. An agent is not texted if the order has since moved to another agent or status. Texts are folded to a safe GSM-7 subset; long ones become several SMS (cost per part UNVERIFIED).

**Provider: Celcom Africa** (D56). Verified from its API page (https://celcomafrica.com/developers, read 2026-12-09): `POST https://isms.celcomafrica.com/api/services/sendsms/` with JSON `partnerID`, `apikey`, `mobile`, `message`, `shortcode` (the registered sender ID); the response lists `respose-code` (200 is success) and `messageid`; error codes 1001 invalid sender ID, 1003 invalid mobile, 1004 low credit, 1006 invalid credentials. **UNVERIFIED, check with one real test send before go-live:** the phone format the endpoint wants (the code sends `2547...`), the full response sample, whether a not-yet-approved sender ID can send, message-length limits, and delivery reports (the page documents polling by message id, not a callback). Celcom's sender ID page lists no documents and says approval takes 3 to 5 business days in Kenya; the earlier note of about 5 to 7 days and KES 6,500 per network came from another page and is also unconfirmed.

**Sender ID paperwork:** the sender name belongs to the company, so the client signs the company documents (certificate of registration; most providers also want a dated, signed, stamped letter authorising the name, check Celcom's list) and the developer submits them in the provider's portal. Register for Safaricom first.

Not built: delivery reports, a tracking link in the SMS (D48, Q43), SMS to the agent they lose an order from, and SMS for manager-created orders.
