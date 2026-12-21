<h1 align="center">NocoBase CRM</h1>
<p align="center"><strong>One workspace for commercial leases, from request to archive.</strong></p>
<p align="center">A Russian-language rental operations CRM built on NocoBase and PostgreSQL.</p>

<p align="center">
  <a href="https://www.nocobase.com/"><img alt="Built on NocoBase" src="https://img.shields.io/badge/Platform-NocoBase-5942A6?style=flat-square"></a>
  <a href="docker-compose.yml"><img alt="PostgreSQL 14" src="https://img.shields.io/badge/PostgreSQL-14-356390?style=flat-square&amp;logo=postgresql&amp;logoColor=white"></a>
  <a href="#local-sandbox"><img alt="Docker Compose" src="https://img.shields.io/badge/Runtime-Docker%20Compose-245C87?style=flat-square&amp;logo=docker&amp;logoColor=white"></a>
  <a href="#at-a-glance"><img alt="Russian-language UI" src="https://img.shields.io/badge/UI-Russian-475569?style=flat-square"></a>
  <a href="LICENSE"><img alt="All rights reserved" src="https://img.shields.io/badge/License-All%20Rights%20Reserved-74492F?style=flat-square"></a>
</p>

<p align="center"><a href="#at-a-glance">Modules</a> · <a href="#contract-workflow">Lease lifecycle</a> · <a href="#architecture">Architecture</a> · <a href="#local-sandbox">Local sandbox</a> · <a href="#checks">Tests</a> · <a href="#license">License</a></p>

---

**NocoBase CRM** is a workspace for teams that manage commercial leases after the first conversation with a tenant. It gives leasing, legal, accounting, and property operations a shared place to answer three questions: **What was agreed? Who acts next? Where is the record?**

The contract registry is the starting point. Open a lease to find the property, counterparty, dates, payment terms, attachments, addenda, and discussion in one card. The application UI and most operator documentation are in Russian.

## At a glance

| Workspace | What teams do there |
| --- | --- |
| **Contract registry** | Find leases in preparation, active leases, and closed contracts. Open the full card, work with documents and addenda, and export a contract PDF. |
| **Property directory and plans** | Organize contracts by property and use the property directory, plans, and object-level views to navigate the portfolio. |
| **Approvals and lease operations** | Move drafts through the appropriate review stages, update date-based rent and operating charges, and track termination. |
| **Company and planning** | Review property-level figures and accruals without working through every contract individually. The registry remains the place to verify the terms behind a number. |
| **Requests and payments** | Track operational requests by property. Submit payment requests, see the current step, and keep the approval record and supporting documents together. |
| **Tasks, calendar, and meetings** | Assign work, schedule individual or recurring tasks and meetings, and return a completed task to work when it needs another pass. |
| **Messenger and mail** | Keep contract-specific discussion on the card. Use the separate messenger for team conversations, attachments, reactions, and calls, or the mail workspace for email. |
| **Counterparty checks** | Show available registration and published debt information inline using the INN (Russian taxpayer ID). Results explain what the source confirmed and where it has no answer. |

## Contract workflow

```mermaid
flowchart LR
    A["Draft"] --> B["In preparation"]
    B -->|"Role-based review"| C["Active lease"]
    A -.->|"Expedited path, where appropriate"| C
    C -->|"Close contract"| D["Read-only archive"]
```

1. **Prepare.** Choose the property, enter the parties and commercial terms, and add the files staff need to review. Counterparty checks do not block opening or saving the card.
2. **Review.** Work through the configured departments and approvers. Keep questions and supporting material with the record instead of splitting the review across inboxes.
3. **Operate.** Once active, the contract is the reference for rent, operating charges, effective dates, addenda, and reminders.
4. **Close.** Move completed contracts out of the active queue while keeping the record available in a read-only archive.

**Example:** A tenant agrees to a rent increase from the first of next month. Staff record the new terms and effective date and attach the addendum to the existing lease. Accounting can check the relevant price period on the card, and the original agreement stays in the same record.

### Access by role and property

Views are not the same as edit rights. The registry and supporting services use role and record-level rules; some workspaces are also limited to assigned properties. For example, an object manager can see scoped operational information without automatically getting write access or access to every attachment. In payment requests, ordinary staff see their own requests and those they participate in; the full registry is limited to the applicable roles.

### What counterparty results mean

- **Registration:** DaData can supply registration information for organizations and individual entrepreneurs when the lookup is configured.
- **Published tax debt:** The Federal Tax Service snapshot used here covers organizations. The UI distinguishes a published amount from a missing row, a stale snapshot, and an unavailable source. No row does **not** mean no debt.
- **Self-employed status:** A separate Federal Tax Service check can confirm the status for a specified date. It does not report debts or income.
- **Affiliation:** An optional lookup can show participation in legal entities when configured. It is off by default. These checks do not score people or automatically block contracts.

See [sources, coverage, and limitations](docs/counterparty-review.md).

## Architecture

```mermaid
flowchart TB
    UI["CRM workspaces and custom RunJS blocks"] --> NB["NocoBase application and access rules"]
    NB --> PG["PostgreSQL 14"]
    UI --> RQ["Requests service"]
    UI --> MS["Mail service"]
    RQ --> NB
    MS --> NB
```

| Layer | Responsibility |
| --- | --- |
| **NocoBase + PostgreSQL** | Native pages, collections, role configuration, contract records, and migrations. |
| **Custom JavaScript blocks** | Registry tabs, contract cards, dashboards, and team workspaces. The [block map](deploy/blocks.json) connects checked-in files to their NocoBase blocks. |
| **Requests service** | Property requests and related workflows, including payments, contract PDF generation, and counterparty review. |
| **Mail service** | IMAP/SMTP integration and mail handling. Optional services are configured separately from the base Compose stack. |
| **Deployment** | GitHub Actions checks commits. The documented deployment agent pulls eligible block updates after CI passes; database migrations, permissions, and service updates have separate operator steps. |

For examples of scoped requests and navigation performance, see the [performance notes and benchmarks](docs/crm-performance-architecture.md). Those benchmarks use synthetic data and do not claim production latency.

## Local sandbox

These instructions are for authorized operators. See [LICENSE](LICENSE) before running the CRM. Use Docker with the Compose plugin and a dedicated local checkout with synthetic records only.

```sh
git clone https://github.com/efrom-K/nocobase-crm.git
cd nocobase-crm
cp .env.example .env
```

1. Set fresh values for `APP_KEY` and `DB_PASSWORD` in `.env`; use the generation commands in [the example](.env.example). Keep `.env` out of Git.
2. In [docker-compose.yml](docker-compose.yml), change the app port mapping to `"127.0.0.1:${APP_PORT:-13000}:80"` so it is only reachable on your machine.
3. Start the stack and inspect its status:

```sh
docker compose up -d
docker compose ps
```

4. Open `http://localhost:13000`, or the port set in `.env`. Stop the local containers with `docker compose down`; this keeps the database volume unless you explicitly remove it.

> **What starts:** the base NocoBase and PostgreSQL services. Compose does not import the custom pages, apply all CRM migrations, or configure the optional services. For a full authorized installation, use the [deployment runbook](docs/deploy.md). Back up the database and persistent service data before applying migrations or metadata changes.

## Repository guide

| Path | What's there |
| --- | --- |
| [`src/`](src/) | Browser modules: contract cards, registry, dashboards, messenger, and operational workspaces |
| [`db/`](db/) | Schema, migrations, and page configuration, not a live database |
| [`plugins/`](plugins/) | Project-specific NocoBase extensions |
| [`requests-service/`](requests-service/) | Service code for requests and related business workflows |
| [`mail-service/`](mail-service/) | Mail integration and service tests |
| [`deploy/blocks.json`](deploy/blocks.json) | Mapping from NocoBase block IDs to source files |
| [`scripts/`](scripts/) and [`tests/`](tests/) | Maintenance tools, repository checks, and regression tests |
| [`docs/`](docs/) | Operator and engineering documentation |

**Working on a page?** Read the [NocoBase flow-engine notes](docs/flow-engine-notes.md) for how page trees and custom blocks are stored, and what the RunJS sandbox supports.

## Checks

The [CI workflow](.github/workflows/ci.yml) runs on pull requests and pushes to `main`. It checks source syntax, JSON, block-map references, and likely accidental disclosure of secrets or personal data. Regression suites cover pricing and accruals, role and property scoping, contract PDFs, counterparty states, messaging, meeting lifecycle, and payment approvals. Database tests use isolated PostgreSQL fixtures; selected browser tests use synthetic records.

From the repo root, with Python 3 and Node.js 22 available:

```sh
python3 scripts/ci_checks.py
node --test tests/crm_role_policies.test.js tests/crm_meetings.test.js
```

Keep production data, database dumps, account details, and .env files out of the repository. Use synthetic data for screenshots and examples.

## License

**Public for viewing.** The current repository does not grant an open-source license for the original CRM. To use or deploy it, request written permission from [efrom-K](https://github.com/efrom-K), subject to the exceptions in [LICENSE](LICENSE).

Previously granted [MIT permissions](https://github.com/efrom-K/nocobase-crm/blob/41abbccbf6ffed6a6792e8981151784eefffcbd7/LICENSE) are unchanged. NocoBase and other third-party components keep their own licenses.
