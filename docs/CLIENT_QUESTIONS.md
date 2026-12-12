# Questions for the client

Plain-language list of what we still need from the company, written so it can be sent to management as it is. Technical details are in `docs/OPEN_QUESTIONS.md` (the source of truth; question numbers in brackets match it). Status date: 2026-12-11. Every "we suggest" below is a proposal, not a confirmed rule.

How to answer: reply to each question with **OK** (accept our suggestion) or write your own answer. A short answer is enough.

## 1. Decisions already made on your behalf (please say OK or tell us to change them)

You asked the developer to decide, so these were done on 2026-12-07. Nothing here costs money.

1. **Google Sheet (Q5, Q17, Q20, Q40).** We added three new tabs to "OADL-AGENTS SHEET ORDERS", one per agent, named `SYSTEM:` plus the agent's tab name. The system will write each order there with an Order ID, a header row and the status in words (Assigned, Dispatched, Rescheduled, Unresponsive, Delivered, Cancelled). If an order moves to another agent, its row in the first agent's tab stays and shows **Reassigned**. **Your three existing tabs were not changed.** Agents should not type in the new tabs; they update orders in the app. If you dislike this, the three new tabs can be deleted and nothing else is affected.
2. **Failed background tasks (Q38).** If sending to the Google Sheet or an SMS fails, the system tries again several times over about an hour, then shows the item to the manager on a "Sync" screen with a "Try again" button. Customers' orders are never affected by this. Is an hour enough, or would you like it to keep trying through the night?
3. **Login protection.** After 10 wrong passwords the account pauses for 15 minutes. This protects against password guessing.

## 2. Needed before the system can be launched for real

| # | Question | Why we ask | We suggest |
|---|---|---|---|
| 1 | **Agents and counties (Q4, Q39).** Please list every agent (name, phone, base town) and the counties each one serves. What should happen to an order from a county nobody covers? | The system can only assign orders automatically when it knows who covers where. We will not guess this. | The manager assigns it by hand (what happens today). |
| 2 | **Products and prices (Q2, Q3, Q24).** The full product list with prices for 1, 2 and 3 items. Is "PROATGUARD" in the sheet a typo for PROSTGUARD? What is the price for 4 or more? Are the example prices from the sample pages (3,999 / 5,499 / 7,999) the client's, or the sheet's (3,999 / 5,500 / 7,000)? | Prices are read from the database, so a wrong price means a wrong order. | Launch with PROSTGUARD only, as already decided, and add products later. |
| 3 | **Product wording and pictures (Q14).** The text and photos for the shop page, and whether any health claims may be used. | The shop currently has neutral placeholder text. Health products have advertising rules we have not verified; the company must approve every word. | You send the text; we do not write medical claims. |
| 4 | **Brand colours and app icon (Q18).** The company's colours, and approval to use the logo as the phone-app icon. | The green in the portal is a placeholder. | Keep the green until you send colours. |
| 5 | **Customer data rules (Q19, Q30).** How long may the company keep customer details, and how long may an agent still see a customer after the order is delivered or cancelled? Is the company registered with Kenya's data protection office? | Names, phones and addresses are personal data. We have not researched the legal duties. | Agents lose access immediately when an order is moved or cancelled; for delivered orders, a short period (you choose how long). Ask a lawyer about the registration. |
| 6 | **Cancellations, returns and refused deliveries (Q15).** What is the policy and who may correct a delivered order? | The system treats Delivered and Cancelled as final. Corrections need an agreed process. | Manager corrections only, always with a reason written down. |
| 7 | **Hours for the "Talk to us" WhatsApp button (Q9).** | The number is known (D46), the hours are not. | Show the hours only if you give them. |

## 3. SMS to customers (needs a decision and money) (Q6, Q41, Q42)

We researched the options (details in `docs/INTEGRATIONS.md`). Nothing has been bought or built.

1. **Do you want SMS at all, and which message?** (a) order received, (b) agent has picked it up and is on the way, (c) delivered. We suggest (a) and (b).
2. **Cost.** A sender name such as "OADL" must be registered with Safaricom. One-off fee about KES 6,500 to 8,700 (depends on the provider), then roughly KES 0.5 to 0.8 per SMS. At 500 orders a month with two messages each, that is about KES 600 to 800 a month. These prices were read from the providers' pages on 2026-12-02 and must be checked again before paying. Do you approve this cost?
3. **Paperwork.** The company's certificate of registration and a dated, signed, stamped letter authorising the sender name, on company letterhead. Who holds these and can scan them?
4. **Agent phone numbers.** The dispatch message would show the delivering agent's phone number. Do the agents agree, and is it their personal number or a company line?
5. **What the customer sees on the tracking page.** Our suggestion: order number and status only; no name, phone, address or agent. Is that acceptable?

## 4. Can wait until after launch

| # | Question | Notes |
|---|---|---|
| 8 | **Stock (Q12, Q13).** How are returns, damaged goods and stock counts handled in practice? Should the shop warn or block when the local agent is out of stock? | The stock screens already exist; the rules around them can be adjusted later. |
| 9 | **Delivery fee (Q8).** Does the amount in the sheet ever include a delivery fee? | None has been seen. |
| 10 | **Agents' phones (Q11).** Android or iPhone? | Affects how reliable alerts are when the app is closed. |
| 11 | **Agent pay and ratings (Q34, Q36).** Fixed fee per delivery? Pay-out requests in the app? Agent ratings or route optimisation? | Not built; wait until you confirm you want them. |
| 12 | **Customer self-service (Q35).** May customers reschedule by themselves from the tracking link? | Not built. |
| 13 | **Shop extras (Q25, Q27).** Struck-through "was" prices and "Save %" badges (these must show a genuine earlier price), and who runs the Facebook ads and what tracking is wanted. | Needs a privacy review first. Not part of the first launch. |
| 14 | **Tie-break for auto-assign (Q37).** If two agents have the same number of open orders, who gets it? | Today: the earlier name. |
| 15 | **Hosting (Q7, Q28).** Approval of the paid hosting plans and their monthly cost. | Check the current prices on Render's pricing page before approving. |
| 16 | **Why a delivery failed (Q44).** Please check our draft list of reasons an agent can pick when a delivery fails, and say what should happen next for each: customer not picking up; phone off or not reachable; customer asked to come another day; customer has no money now; customer refused the order; wrong or unclear location; customer cancelled; other (with a note). | Lets you see why orders fail, per agent and per ad, instead of one "unresponsive" label. |
| 17 | **Cash agents hold (Q45).** How and when do agents hand over the cash they collect, and is there a limit on how much they may hold? | Today we record what each agent collected, not what they handed over. |
| 18 | **When to stop trying (Q46).** After how many failed tries, or how many days, should an order be cancelled and its stock returned? | Today an order can be retried forever. |
| 19 | **Reminder SMS (Q47).** Should customers get a reminder the day before a rescheduled delivery? | Needs SMS (section 3) first. |
| 20 | **Proof of delivery (Q48).** Is the agent's word plus the payment record enough, or do you want a code the customer gives the agent, or a photo? | A code needs SMS; photos need paid file storage. |

## 5. What we will do when you answer

- Sheet sync is built and switched off. We switch it on after your OK on section 1, item 1, and access to the sheet for our service login.
- SMS cannot start until section 3 is answered and the paperwork is in hand.
- Anything not answered stays marked `UNCONFIRMED` in the docs and is not built.
