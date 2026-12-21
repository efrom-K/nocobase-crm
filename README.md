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

<p align="center"><a href="#at-a-glance">Features</a> · <a href="#contract-workflow">Workflow</a> · <a href="#local-sandbox">Local sandbox</a> · <a href="#repository-guide">Repository guide</a></p>

---

**NocoBase CRM** brings leasing, legal, accounting, and operations into the same contract workflow. The contract registry is the starting point: open a lease, check who owns the next step, and find its documents, payment terms, and discussion in one place. The application UI and most engineering notes are in Russian.

## At a glance

| Workspace | What it does |
| --- | --- |
| **Contract registry** | Keeps in-preparation, active, and archived leases separate. Contract cards bring together contacts, files, addenda, responsibilities, and history. |
| **Approvals and drafts** | Starts with a draft and routes normal contracts through role-based stages. An expedited path is available when draft-to-active is the intended workflow. |
| **Lease operations** | Handles rent and operating charges, date-based pricing, termination reminders, and read-only access to archived contracts. |
| **Counterparty checks** | Shows available registration and published debt signals inline. Missing or unavailable data is not treated as a clean result. |
| **Team coordination** | Offers notifications, contract discussions, a messenger, tasks, and meetings alongside the registry. |

## Contract workflow

```mermaid
flowchart LR
    A["Draft"] --> B["In preparation"]
    B -->|"Role-based approval"| C["Active lease"]
    C -->|"Close contract"| D["Read-only archive"]
```

Files, addenda, contacts, and discussion stay with the contract as it moves through the workflow. For urgent contracts, the expedited path publishes an active lease from its draft rather than sending it through the normal approval sequence.

## Local sandbox

These instructions are for authorized operators. See [License](LICENSE) before running the CRM.

Use Docker with the Compose plugin. For a local evaluation, bind the published app port to loopback rather than exposing it on your network.

```sh
git clone https://github.com/efrom-K/nocobase-crm.git
cd nocobase-crm
cp .env.example .env
```

Set `APP_KEY` and `DB_PASSWORD` in `.env` with fresh local values. In your local copy of `docker-compose.yml`, change the app port mapping to `"127.0.0.1:${APP_PORT:-13000}:80"` before starting:

```sh
docker compose up -d
```

Open `http://localhost:13000`, or the port you set. Compose starts the **base NocoBase and PostgreSQL services**. It does not import the custom pages, apply all CRM migrations, or configure optional services. See the [deployment notes](docs/deploy.md) for what needs to be installed separately. Use only synthetic records in an evaluation instance.

## Repository guide

| Path | What's there |
| --- | --- |
| [`src/`](src/) | NocoBase UI blocks, including the registry, contract cards, and team modules |
| [`db/`](db/) | Schema, migrations, and page configuration rather than a live database |
| [`plugins/`](plugins/) | Project-specific NocoBase extensions |
| [`scripts/`](scripts/) | Setup, maintenance, and repository checks |
| [`tests/`](tests/) | Regression tests for workflows, access rules, and calculations |
| [`docs/`](docs/) | Integration and engineering notes |

**Read next:** [Deployment](docs/deploy.md) · [NocoBase flow-engine notes](docs/flow-engine-notes.md) · [Counterparty checks and limitations](docs/counterparty-review.md) · [Performance architecture](docs/crm-performance-architecture.md)

## Checks

GitHub Actions runs the [CI workflow](.github/workflows/ci.yml). To run the repository checks locally:

```sh
python3 scripts/ci_checks.py
```

Keep keys, real tenant records, database dumps, and production configuration out of the repository.

## License

**Public for viewing.** The current repository does not grant an open-source license for the original CRM. To use or deploy it, request written permission from [efrom-K](https://github.com/efrom-K), subject to the exceptions in [LICENSE](LICENSE).

Previously granted [MIT permissions](https://github.com/efrom-K/nocobase-crm/blob/41abbccbf6ffed6a6792e8981151784eefffcbd7/LICENSE) are unchanged. NocoBase and other third-party components keep their own licenses.

