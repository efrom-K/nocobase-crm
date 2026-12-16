# CRM workspace consistency pass

Reference: Home → Company and Executive Summary, plus the contract register.
Keep their established scan hierarchy and the existing module boundaries.
The shared workspace fragment borrows their heading, border, surface, focus
and control patterns only where a module opts in. Semantic statuses keep
their existing meaning. Do not copy dashboard density into a conversation
or a floor-plan canvas. No CMS schema, API or role changes.

## Deployable web surfaces

| Area | Screen families reviewed in code | This pass |
| --- | --- | --- |
| Home / Company, Executive Summary | attention, cards, tables, drilldowns | visual reference; unchanged |
| Contract register, contract cards, object sidebar, registry search | filters, detail, modals, create, search | visual reference; unchanged |
| Requests | list, board, stats/KPI/assignments, create, detail and actions | separate section navigation, prominent creation, accessible state/text, wrapping |
| Tasks | list, board, reports, detail and command forms | named filters, selected state, keyboard-scrollable reports, consistent actions |
| Employees / HR | directory, org structure, HR dashboard and detail, export | headings, long lists and overflow, status/accent patterns |
| Administrative department | overview and subpages (routine, expenses, subscriptions, powers, letters, access logs) | scoped components, keyboard-scrollable tables, empty/loading/error states |
| Payment requests | list, board, overview, submission and details | separate secondary reports from primary creation, state/accessibility refinements |
| Calendar / Meetings | month, agenda, partial failures; meeting stats/details | calendar status surfaces; preserve #132 Meetings design |
| Manager dashboard | plan, room/detail, attention, object table | shared reference heading and buttons, responsive controls, table region |
| IT dashboard | overview, lists by status, filters, editor | state/label improvements, local table scroll and mobile controls |
| Plans and rooms | map, floor, room table/cards and plan tools | heading, loading and mobile tap targets; preserve canvas/map behavior |
| Messenger / Mail | inbox/conversation lists, empty/loading, compose and dialogs | consistent state cards, spacing and scoped focus; no changes to message delivery |
| CRM settings | drawer, per-module config, employee settings/modal | drawer typography, cards and load/error styling; no scope or permissions changes |
| Passwords | external link and embedded Vaultwarden | link fallback only; external vault layout and auth explicitly untouched |

Production authenticated role-by-role screenshots, third-party iframe interiors,
and end-to-end UI for every nested state are not verified by this code audit.
The included tests and local browser smoke tests use synthetic or fixture data.

## Verification

- Repository syntax, assembled NocoBase block rules and secret checks: `python3 scripts/ci_checks.py`.
- 24 Node tests: `node --test tests/*.test.js tests/aho_dates_test.js tests/mail_quote_security_test.js`.
- Chrome 320px and 1100px, synthetic requests: the actual module header renderer
  (list to report, selected control, supervisor-only navigation, degraded service warning).
- Chrome 320px and 1100px, synthetic IT journal: actual entry script (overview,
  table, search empty state, editor/cancel and read-only action visibility).
- Unit tests cover shared stylesheet installation and focusable list/board card
  activation for keyboard without intercepting nested forms.
- Chrome 320px and 1100px, synthetic communications: mail filter/search and
  selection toolbar, messenger folder selection and focus restoration, empty
  folder, and separate conversation/menu activation. No network actions.
