#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
cd "$(git rev-parse --show-toplevel)"
[[ "$(git rev-parse HEAD)" == "${GITHUB_SHA:?expected checked-out CI SHA}" ]]
tmp=$(mktemp -d);project="hr_transfer_ci_${GITHUB_RUN_ID:?}_${GITHUB_RUN_ATTEMPT:?}"
export HR_QA_APP_KEY=$(openssl rand -hex 32) HR_QA_DB_PASSWORD=$(openssl rand -hex 16) HR_QA_PASSWORD=$(openssl rand -hex 16)
cp tests/hr_stage/{compose.yml,fixture.cjs} "$tmp/"
(cd plugins/hr-transfers && npm pack --ignore-scripts --silent --pack-destination "$tmp")
cp "$tmp"/kn-crm-plugin-hr-transfers-*.tgz "$tmp/package.tgz"
dc(){ docker compose -p "$project" -f "$tmp/compose.yml" "$@"; }
trap 'dc down -v --remove-orphans >/dev/null; rm -rf -- "$tmp"' EXIT
dc up -d
dc exec -T app node /private-qa/fixture.cjs seed
dc exec -T pg psql -X -v ON_ERROR_STOP=1 -1 -U hr_fixture -d hr_fixture < plugins/hr-transfers/up.sql
dc exec -T app yarn nocobase pm add /private-qa/plugin.tgz
dc exec -T app yarn nocobase pm enable @kn-crm/plugin-hr-transfers
dc exec -T app node /private-qa/fixture.cjs test
