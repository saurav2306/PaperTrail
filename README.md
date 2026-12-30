# PaperTrail

An order queue for a document services team and a separate status page for customers. The app uses React, TypeScript, Fastify and SQLite through Node’s built-in `node:sqlite` module.

## Run locally

Use **Node.js 22.17 or later in the 22.x line**, or **Node.js 24**, with npm. If you downloaded a ZIP, open the inner `papertrail` folder containing `package.json` first. From that folder run these three commands in order.

```sh
npm ci
npm test
npm start
```

The scripts enable TypeScript execution explicitly. On Node 22.17, warnings about type stripping or SQLite are expected. The test summary should show 12 passes and zero failures.

Open [Orders](http://127.0.0.1:3000) or [Customer status](http://127.0.0.1:3000/track). The first start creates `data/papertrail.sqlite` and imports `orders.json`. Restarts preserve edits. For a fresh demo, stop the server and move the database file aside before restarting. The tests use separate databases.

The comparison day defaults to **Monday, 11 January 2027** in [server/main.ts](server/main.ts). Set `APP_TODAY` to a valid `YYYY-MM-DD` before starting to override it. The server also accepts `PORT`, `DB_PATH` and `TRACKING_ONLY=1`. The last option removes all staff API routes.

## A two-minute review

1. Check the initial counts. There are 12 orders, 11 open, 4 late, 4 at risk and 2 on hold. The hold count overlaps the timing categories.
2. Combine **Late** and **On hold**. Open PT-1009 to see how the missing reason is handled.
3. Clear the filters. Select **Morning picks** and compare Noah’s priority date with the due date in his order.
4. Open PT-1002. Enter a name, place it on hold with a reason, resume and move it to Submitted. Check the three history entries, then refresh.
5. Try `PT-1002` with `daniel.okoro@example.com` in the customer view. Try `PT-1004` with `lucas.pereira@example.com` to see a paused order without its internal note.

## Decisions about dates and untidy data

- The working-day clock starts **after** receipt. Weekends are skipped and public holidays count if they fall on a weekday. Fingerprinting takes 3 working days, an apostille 7 and a police certificate 10. PT-1006 arrived on a Saturday, so Monday is day one.
- A hold keeps the original deadline visible. A past target is late. A target from today through the second following working day is at risk. Delivered orders have their own status and sort last. Customer requests affect prioritization only.
- Every new hold needs a nonblank reason. PT-1009 keeps its missing reason with a visible warning. Resuming resets `stageSince` to the effective day and restores exactly `heldFrom`. History retains reasons after release.
- Matching email, service, receipt date and requested date flag possible duplicates. PT-1007 and PT-1008 keep separate identities until a human confirms otherwise. Email comparisons ignore case and surrounding spaces, including PT-1003’s trailing space.
- Imported rows are snapshots. History starts with the first in-app change. It stores the actual UTC timestamp and the effective business date separately. The demo displays the effective date with the UTC time of day.

## Part 2 · Which ten orders come first?

Morning picks ranks open orders by the earlier of the service deadline and the customer’s requested date. It breaks ties by longest wait in the current stage, then by reference. It takes up to ten across the whole queue, even if someone left a filter on. Each row suggests an action. A hold can still need a call.

For example, Noah needs his certificate on 14 January. That puts him ahead of Tom’s 15 January service target, even though Noah’s own service target is 22 January.

The ranking can waste a slot on a blocked order if the team already followed up this morning. Before adding a score, I’d ask the lead which holds are actionable, where the next follow-up date lives and whether a quick delivery should ever outrank an older blocked case.

## Where the rules live

| File | Responsibility |
| --- | --- |
| [shared/types.ts](shared/types.ts) | Service targets, ordered stages and response shapes |
| [server/rules.ts](server/rules.ts) | Dates, legal moves, ranking and the customer field allowlist |
| [server/store.ts](server/store.ts) | Schema, repeatable import and transactional changes |
| [server/api.ts](server/api.ts) | Request validation, staff endpoints and reference plus email lookup |
| [client](client) | React queue, order details, history and customer tracking |
| [tests](tests) | Calendar rules, direct API calls, privacy, concurrent edits and rollback |

The most important guarantee is in `store.change`. A write transaction reads the current order, checks the client's version and validates the requested stage. The update and history insert commit together. A stale edit receives HTTP 409. One integration test forces the history insert to fail and checks that the order remains unchanged.

## Learning exercise · fast-check

The [package examples](https://github.com/dubzzz/fast-check#readme) led to a small experiment with a deliberately false claim that adding three calendar days always works for fingerprinting. Run `npm run learn` to reproduce it. The surprising part was **shrinking**. The failing offset changed from 10 days after Monday to 5, 3 and finally 2. Those are simpler versions of a failing input. Wednesday 13 January plus three calendar days lands on Saturday, while the correct deadline is Monday 18 January.

The real [calendar test](tests/calendar.test.ts) generates 500 reproducible cases. It checks the result by counting full weeks and leftover weekdays independently of the production loop.

## Development Experience and AI Assistance

I worked on PaperTrail with the help of ChatGPT and Codex. I used these tools for code generation, debugging, automated testing, documentation and preparing the project.

I personally ran and tested the application on Windows, checked the dashboard against the sample data and reviewed the order prioritization logic.

During testing, I encountered two issues. The first was related to TypeScript execution on Node.js 22, and the second was a SQLite file-locking issue during test cleanup. I shared the errors with Codex and worked through the suggested fixes. This helped me understand the importance of environment compatibility and proper database connection management.

## Time Spent

I spent approximately 3 hours setting up, testing, debugging and reviewing the project.

## Limitations and Future Improvements

The current application uses a simple operator name for tracking order changes. Given more time, I would improve the application by adding:

- User authentication and role-based access control.
- Email notifications for order status updates.
- Follow-up reminders for orders placed on hold.
- Rate limiting for customer status requests.
- Production deployment and database monitoring.

One improvement I would particularly like to explore is making the Morning Picks feature more effective by considering previous follow-ups, so the team can avoid repeatedly prioritizing orders that are already being handled.

## Testing Experience

I tested the application locally on Windows using Node.js
22.17.0. During testing, I encountered TypeScript execution
issues and a SQLite file-locking issue during test cleanup.

I also verified the order dashboard, priority ranking,
stage transitions and customer tracking functionality.
