# CRM navigation performance: stop blocking usable content on background work

Base: main `1515d9c`. Built and measured in an isolated cloud checkout, not on the Mac
or production. The application still uses its native NocoBase tables, formulas,
RBAC, dates, export shapes and established designs.

## What changed

- **Company:** Core overview data and optional price/participant data no longer
  share a startup barrier. Object detail reads only contract IDs already
  returned in the scoped initial read. Price batches are limited to 100 IDs
  with at most three in flight. Planning and Excel only compute or export
  with a complete price snapshot; failures are explicit, not zero totals.
  Results are not reused across a change of mount, identity or active role.
- **Registry:** The visible native resource's documented `refresh` event
  drives row badges; tab activation handles re-entry. No repeating table
  repaint loops. Feature timers, response interception and enrichment now
  belong to the mounted screen. Price periods are read only for the activated
  native type. Interception excludes unpaginated/lookup reads, mismatched
  credentials and unrelated tables; the two supplemental pin reads may run
  in parallel. Stock table fetches and existing server-side ACL still own
  the base row list.
- **Tasks, Requests, HR and AHO:** One live-refresh pipeline per connected
  visible mount, with tracks for a local write, transient failure, active
  editing, token/role transition and teardown. No global user-data cache.
- **Messenger:** One visible summary read in flight; unchanged summaries
  do not replace list rows. An opt-in conditional response can omit
  the previously observed content when it matches the freshly scoped
  snapshot. The server still performs its membership and data reads on
  every request, so this is not a database optimization. Legacy clients
  and selected-thread/message paths are unchanged.

## Measurements

`CHROMIUM_BIN=/path/to/chromium python tests/company_dashboard_browser.py --baseline-ref 1515d9c`

`CHROMIUM_BIN=/path/to/chromium python benchmarks/registry_runtime.py 1515d9c`

`CHROMIUM_BIN=/path/to/chromium python benchmarks/registry_runtime.py working`

The benchmark uses the actual checked-in RunJS sources in Chromium, a synthetic
NocoBase-shaped API and synthetic rows, no credentials or real business data.
The Registry harness substitutes the native model emitter, whose event and
pagination shape were checked against the public NocoBase 2.2.7 flow engine
source, as well as neighboring blocks; it does not measure live NocoBase bootstrap
or server response time. Company medians (3 runs, 240 active rows, slow optional
price request deliberately delayed 350 ms):

| Scenario | Baseline | Candidate |
|---|---:|---:|
| Company feedback | 8.9 ms | 11.2 ms |
| Company usable overview | 372.1 ms | 62.0 ms |
| Company initial API reads | 5 | 4 |
| Company initial uncompressed response JSON | 556,508 B | 94,292 B |
| Company warm object revisit | 47.6 ms | 48.3 ms |
| Registry DOM queries during 3.6 s idle (sample) | 42 | 0 |
| Registry scoped API reads in 4.5 s after leaving (sample) | 2 | 0 |
| Registry DOM queries in 4.5 s after leaving (sample) | 57 | 0 |
| Registry rows usable with enrichment after native replacement (sample) | 204 ms | 54 ms |
| Registry cold row plus badge (sample) | 66 ms | 72 ms |

Company totals, Planning and the arrays handed to Excel matched baseline
for the tested data. Two roles, keyboard tab selection and stale replies
were exercised in Chromium. The Messenger VM reproduced 1 instead of 6 DOM
writes across 6 refreshes. The server fixture measured an unchanged summary
body of 101 B versus over 1 KB including a synthetic message. It executed
the same number of scoped database reads.

## Remaining structural costs and release gate

The current manifest produces 23 native blocks, about 6.46 MB combined
expanded source (1.72 MB if each is gzipped individually; not a measured
page transfer). In that manifest the shell bell is copied into 22 blocks,
profile into 19, and settings UI into 16. The largest blocks are HR
(~640 KB expanded), AHO (~472 KB) and contract cards (~460 KB). These sizes
are diagnostic, not what a single CRM page necessarily downloads. A native
shell module with explicit route chunk ownership and a versioned,
same-origin loading contract is a follow-up; it needs staged compatibility
testing of NocoBase's RunJS sandbox, asset roll-forward/rollback and supported
routing, not CDN scripts or a speculative cross-user cache. Company still
reads the four overview projections to compute exact aggregates locally;
if real cold traces are still dominated by records, an authenticated
server-side summary/aggregation endpoint is the next lever.

The changes in `_crm-live.js` re-expand into the live Requests block. The
optional Messenger traffic commit also touches the shared requests service.
If rolling out with role PR #134, keep its reviewed release and ACL snapshot
first, verify the assignment handoff, then rebase/review this package against
the released main and compare both the composed Requests block and
service hashes. Do not mix the role gate with concurrent main changes.
No runtime/HTML production smoke, role assignment or deployment occurred
during this performance work.

## Wave II: Messenger, Mail and Tasks

Wave II baseline is the local Wave I tip `5347481`, not live NocoBase.

- **Messenger startup:** authorized identity, setup and list requests overlap.
  Data becomes visible only after identity and availability are confirmed.
  An explicitly selected summary projection avoids the NocoBase author
  relationship expansion without changing ordering, preview or unread
  rules or the legacy clients' response. A validated unchanged snapshot
  avoids both remapping models and rebuilding the DOM.
- **Messenger thread:** initial limit 48 rather than up to 500; earlier
  messages or out-of-window quoted messages load on demand using the
  existing ordered read, up to the same previous 500-message boundary.
  Keyed row reconciliation preserves focused and playing unchanged nodes;
  the composer is independent. Coalesced polling and a trailing explicit
  refresh protect against a poll racing a send. No thread polling in a
  hidden page, no repaint from an obsolete route/role/conversation.
  An optional conditional read returns about 100 bytes if the exact
  limit's snapshot remains identical after a fresh server membership
  check. Only four small snapshots are kept in mounted memory, never
  on disk; reopening waits for the server before showing content.
  No WebSocket or new infrastructure was introduced.
- **Mail:** one authenticated local metadata bootstrap replaces the
  sequential availability, mailbox, identity, preferences and schedule
  requests. Default Inbox queues ahead of folder counts; exact deep links
  still use the right folder. IMAP thread discovery uses topology without
  per-folder STATUS requests; sidebar counts are still refreshed. Contact
  lookup starts only on meaningful autocomplete. Existing preview memo
  is explicitly scoped to the authorized internal mailbox key.
- **Tasks:** 6 → 4 initial collection reads and no contract directory on
  startup; selected-object form reads and single ID card labels only.

Chromium, synthetic endpoint delays with identical input per comparison:
- Messenger with eight messages / 70 ms delay: actionable list about
  317 → 117 ms; warm short-thread latency showed no improvement.
- Messenger with 500 messages / 170 ms delay: actionable list about
  851 → 219 ms; first thread about 514 → 239 ms, 500 → 48 rows and
  217,971 → 21,050 uncompressed JSON bytes. Reopen about 496 → 253 ms,
  with the unchanged response 100 bytes versus 217,971 bytes in this fixture.
- Mail: two independent runs brought usable Inbox from 537–580 to
  130–158 ms, blocking requests 8 → 2 and automatic directory reads 2 → 0.
- Tasks: VM fixture confirms request count, scoped query shapes and role
  change rejection, not real latency.

`CHROMIUM_BIN=/path/to/chromium python benchmarks/messenger_runtime.py 5347481`
and `…/messenger_runtime.py working` reproduce the browser experiment.
`CHROMIUM_BIN=/path/to/chromium python tests/mail_bootstrap_browser.py --baseline-ref 5347481`
runs Mail comparisons. Fixtures do not use production, private mail or chat.
They exercise keyboard, earlier messages and a retained draft, stable rows
on edits, request failure and retry, revoked access, role/chat/mailbox
transitions and hidden tabs. They do not measure backend PostgreSQL/IMAP
latency, test real microphone/call sessions, or prove a production SLA.
Conditional reads still hit the currently scoped backend; this is a payload
and render optimization, not the elimination of chat database polling.

Keep the Wave II Messenger backend projection/validator commit separate
from its backwards-compatible UI. The Mail bootstrap commit changes both
the existing mail service and its UI, with legacy client routes intact
and rolling fallback for browsers that meet an older server. Mail and
requests services are distinct restarts; include them in a reviewed
rollout only, after the exact role #134 gate and with fresh live smoke.

## Wave III: contract registry critical path

Wave III baseline is the local Wave II tip `b6b271a`.

- The authorized native first page already contains many notification or
  extra-price pinned rows. Reuse those rows in-memory within that response.
  Missing unread rows still use the same guarded server read; any partially
  present extra-price group stays sorted by the server, preserving collation,
  filter conditions and role/object ACL. Native totals and page-two pin
  exclusions are unchanged. No row cache survives a query, role or mount.
- Saved page size becomes an activation preference, not an instruction to
  immediately re-query hidden tables. Completed/Archive and Closing share
  one native model; apply its closure filter and pending size before one
  refresh. An in-flight native read can apply already-known pins without
  forcing an overlapping refresh of the same model.
- The sidebar applies each deep-link filter before one visible read and
  executes independent hidden refreshes in parallel rather than re-reading
  the active view. Stale debounced search from another tab, reset field,
  token, role or mount is discarded rather than applied to a different
  resource; the seven search fields and includes semantics are unchanged.
- Contract cards expose core authorized actions before contacts, addenda
  and price schedule hydrate. Price-dependent forms remain locked until
  pricing succeeds; closing/replacing/switching role suppresses stale
  hydration. Completed card startup uses its existing scoped document
  projection. No change to export, recorded totals, ACL or registry design.

Chromium actual RunJS blocks on a mocked native resource and a deterministic
12,000-record registry (95 ms page transport, 120 ms supplemental pin read).
A first comparison, median of three:

| Scenario | Wave II | Wave III |
|---|---:|---:|
| Registry first useful row | 323 ms | 135 ms |
| Registry visible saved 50-row page | 515 ms | 226 ms |
| Initial native reads | 7 | 4 |
| Initial hidden native reads | 4 | 2 |
| Initial supplementary pin reads | 3 | 0 |
| Search result with 300 ms debounce | 567 ms | 574 ms |
| Page 2 usable | 118 ms | 135 ms |
| Tab revisit usable | 24 ms | 43 ms |
| Contract editor core usable, separate synthetic modal fixture | 382 ms | 38 ms |

Only cold/critical-path speedup demonstrated reliably by this sample;
no faster search, pagination or tab revisit claim. Browser fixtures also
check first-page total, search inclusion, page-two dedupe, native
Closing filter, keyboard tabs, role/object boundary, re-entry and stale
requests. The sidebar fixture separately checks 4 → 3 native refreshes
for combined deep links; tests cover fallback when authorized rows cannot
be obtained from the current page. For production performance, get
authenticated traces with actual native NocoBase bootstrap, database and
representative ACLs first. The checked-in model export has three native
table siblings; hiding in RunJS cannot safely stop their initial mount.
Native tab/schema virtualization is deliberately not included.

`CHROMIUM_BIN=/path/to/chromium python benchmarks/registry_critical_path.py b6b271a`
and `…/registry_critical_path.py working` reproduce the registry test.
`CHROMIUM_BIN=/path/to/chromium python tests/registry_modal_perf_browser.py --baseline-ref b6b271a`
covers modal boot, successful/failed price hydration and closing while
a request is in flight.

The integrated three-run follow-up also sampled fresh native models in the
same browser context: route re-entry first row 322 → 209 ms. Its cold first
row was 323 → 120 ms and saved 50-row page 508 → 230 ms. Search remained
approximately 560 ms and the page-two sample showed no clear improvement.

## Persistent cycle after Wave III

Source baseline `7af111a`:

1. **Executive Summary:** visible revenue and contract cards no longer
   wait for people, records, facilities and access summaries. Two bounded
   lanes (six priority + three background) keep cards progressively
   useful, while exact price-dependent plan figures remain pending until
   inputs are ready. In the actual RunJS Chromium fixture: usable monthly
   revenue 429 → 83 ms, 23 → 8 completed reads before useful data, and
   peak in-flight 23 → 9. Final displayed values, alert chips, denied
   resources and discarded obsolete role/token data were checked.
   Run: `CHROMIUM_BIN=/path/to/chromium python tests/ceo_dashboard_browser.py --baseline-ref 7af111a`.
2. **Payments statistics:** «Сумма / Количество» preserves the report
   and updates only the already-calculated chart slots. A synthetic
   8,000-row JavaScript/DOM stub sample for 20 toggles found
   20 → 0 full report writes and ~3.47 s → ~1 ms of measured JS work.
   This excludes actual layout, browser input latency and network.
   Exact totals, active metric, refreshing the model and export are covered.
3. **Registry server search:** verified the PostgreSQL NocoBase 2.2.7
   `$includes` form from the published database package:
   `CAST(column AS TEXT) ILIKE '%…%'`, OR across seven existing fields.
   The disposable PGlite 17.5 benchmark uses 60,000 synthetic rows,
   distinct object scopes, closure, sort, pages and literal wildcard inputs,
   and checks exact rows and totals against unindexed results. It does not
   model the installed PostgreSQL version or native ACL joins. Selective
   unrestricted count benefited strongly from GIN (~217 → 2 ms), but a
   representative scoped count got slower (~55 → 104 ms) and one table's
   index cost 12.4 MB. A trial 3.0 MB B-tree on scope columns helped the
   single-object path (~17/21 → 5/5 ms count/page) and a common scoped
   count (~24 → 13 ms), not unrestricted search; the combination was
   not uniformly better. No index, search dependency or DDL is shipped.
   The report identifies the narrow candidate for a separate, approved
   native Postgres/ACL plan check (`EXPLAIN`/existing indexes/row counts),
   not a migration or a production performance claim.
   Run: `npm install --prefix /tmp/crm-registry-pg @electric-sql/pglite@0.3.15`
   then `CRM_PGLITE_DIST=/tmp/crm-registry-pg/node_modules/@electric-sql/pglite/dist node benchmarks/registry_sql_search.mjs`.
