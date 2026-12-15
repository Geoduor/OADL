# Questions for the client

Plain-language list of what we still need from the company, written so it can be sent to management as it is. Technical details are in `docs/OPEN_QUESTIONS.md` (the source of truth; question and decision numbers in brackets match it). Status date: 2026-12-15. Every "we suggest" below is a proposal, not a confirmed rule.

How to answer: reply to each question with **OK** (accept our suggestion) or write your own answer. A short answer is enough.

## 1. Answered on 2026-12-15 (thank you)

- **Agents and regions (D62):** Nairobi agent for Nairobi and Central Kenya, Coast agent for the coastal region, Kisumu agent for Kisumu, Western and Nyanza.
- **Google Sheet (D63):** the new `SYSTEM:` tabs are OK. Column A of your old tabs is the delivery date.
- **SMS (D64):** sender name OADL; the company has the documents; the message wording is OK; agents agree to their personal number in the dispatch message.
- **WhatsApp hours (D71):** 24/7.
- **Proof of delivery (D71):** the customer paying on delivery is enough. No code or photo.
- **Cash (D69):** agents send the day's money to the manager each evening, after their expenses.

## 2. Decided for you on 2026-12-15 (please say OK or tell us to change them)

You asked us to choose these. Nothing here is built yet, so any of them can still change.

1. **SMS account (D64).** The SMS account is opened in the company's name with Celcom Africa, so the sender name stays with the company. The developer gets access to send the messages.
2. **SMS limit (D65).** At most 6 customer messages to one phone number a day. This stops someone using fake orders to run up the SMS bill. Agent messages are not limited.
3. **Customer data (D66).** Order records are kept 5 years (the tax record period). A customer's name, phone and location are removed 2 years after their last order. An agent sees a customer's details only while the order is with them and for 7 days after delivery.
4. **Cancellations and returns (D67).** Customers cancel free any time before delivery. A refused order is cancelled, the stock goes back to the agent and the customer owes nothing. After delivery, returns only for a damaged, wrong or expired product reported within 48 hours on WhatsApp, with a replacement or an M-Pesa refund. Opened bottles cannot be returned otherwise. Only the manager corrects a delivered order, with a reason.
5. **Failed deliveries (D68).** Not picking up or phone off: try again the next day. Asked for another day or no money now: move to the day the customer gives. Wrong location: the agent calls, then the manager confirms. Refused or cancelled: cancel and return the stock. Anything else: the manager decides.
6. **Cash details (D69).** Each evening the agent enters the day's expenses in the app and sends the rest by M-Pesa before 9 PM. The manager confirms receipt. The app shows how much each agent still holds and flags anything still held the next morning.
7. **When to stop trying (D70).** After 3 failed tries or 7 days, whichever comes first, the order goes to the manager. If the manager cannot reach the customer, the order is cancelled and the stock returned.

Earlier decisions still waiting for your OK:

8. **Failed background tasks (Q38).** If sending to the Google Sheet or an SMS fails, the system tries again several times over about an hour, then shows the item to the manager on a "Sync" screen with a "Try again" button. Is an hour enough, or would you like it to keep trying through the night?
9. **Login protection (D50).** After 10 wrong passwords the account pauses for 15 minutes, then gets 10 fresh tries. The sign-in page also has a bot check. This protects against password guessing.

## 3. Still needed before the system can be launched for real

| # | Question | Why we ask | We suggest |
|---|---|---|---|
| 1 | **Counties per region (Q4).** Which counties belong to Nairobi/Central, to the Coast and to Kisumu/Western/Nyanza? | Auto-assign works by county. We will not guess the list. | A county outside all three is assigned by the manager by hand. |
| 2 | **Products and prices (Q2, Q3, Q24).** The full product list with prices for 1, 2 and 3 items. Is "PROATGUARD" in the sheet a typo for PROSTGUARD? What is the price for 4 or more? | Prices are read from the database, so a wrong price means a wrong order. | Launch with PROSTGUARD only, as already decided, and add products later. |
| 3 | **Product wording (Q14).** Please approve or change the draft below, and send the ingredients and daily dose from the label. Is Prost Guard registered with the Pharmacy and Poisons Board, and are the shop page and Facebook/WhatsApp ads approved by PPB and overseen by a pharmacist? | Health product ads in Kenya need PPB approval (PPB guideline of July 2022, read from a law firm's summary; not legal advice). | Use the draft below once you approve it. |
| 4 | **App icon (Q18).** May we use the logo as the phone-app icon? | The colours are settled (D57). | Use the logo. |
| 5 | **Data protection registration (D66).** Please check whether the company must register with the Office of the Data Protection Commissioner. | The exemption needs turnover under KES 5 million, fewer than 10 staff and a business outside the listed sectors; health is listed. | Register if in doubt. |
| 6 | **SMS account and documents (D64).** Please open the Celcom Africa account in the company's name and send the certificate of registration and a signed, stamped letter on letterhead authorising the sender name "OADL". | Sender name approval takes 3 to 5 business days after the documents arrive (Celcom's page, read 2026-12-15). | |
| 7 | **Tracking page (Q43).** The customer's tracking page shows the order number and status only: no name, phone, address or agent. Is that acceptable? | Already built this way. | OK as built. |

**Draft product wording (from the bottle's label; please check it):**

> Prost Guard by VRTX is a dietary supplement for men's prostate health, 60 capsules per bottle. It supports healthy urine flow, promotes bladder health and supports immune function. Take as directed on the label. It is a dietary supplement, not a medicine, and is not meant to diagnose, treat, cure or prevent any disease. If you have a medical condition, take other medicines or have trouble passing urine, talk to a doctor before use.

## 4. Can wait until after launch

| # | Question | Notes |
|---|---|---|
| 8 | **Stock (Q12, Q13).** How are returns, damaged goods and stock counts handled in practice? Should the shop warn or block when the local agent is out of stock? | The stock screens already exist; the rules around them can be adjusted later. |
| 9 | **Delivery fee (Q8).** Does the amount in the sheet ever include a delivery fee? | None has been seen. |
| 10 | **Agents' phones (Q11).** Android or iPhone? | Affects how reliable alerts are when the app is closed. |
| 11 | **Agent pay and ratings (Q34, Q36).** Do agents earn a fixed fee per delivery? Pay-out requests in the app? Agent ratings or route optimisation? | Not built; wait until you confirm you want them. |
| 12 | **Customer self-service (Q35).** May customers reschedule by themselves from the tracking link? | Not built. |
| 13 | **Shop extras (Q25, Q27).** Struck-through "was" prices and "Save %" badges (these must show a genuine earlier price), and who runs the Facebook ads and what tracking is wanted. | Needs a privacy review first. Not part of the first launch. |
| 14 | **Tie-break for auto-assign (Q37).** If two agents have the same number of open orders, who gets it? | Today: the earlier name. |
| 15 | **Hosting (Q7, Q28).** Approval of the paid hosting plans and their monthly cost. | Check the current prices on Render's pricing page before approving. |
| 16 | **Reminder SMS (Q47).** Should customers get a reminder the day before a rescheduled delivery? | Needs SMS live first. |

## 5. What we will do next

- Sheet sync is built and switched off. We switch it on once our service login has access to the sheet (your OK on the tabs is recorded, D63).
- SMS starts once the Celcom account and the "OADL" sender name are approved.
- The decisions in section 2 are recorded but not built. We build them one at a time, after your OK.
- Anything not answered stays marked `UNCONFIRMED` in the docs and is not built.
