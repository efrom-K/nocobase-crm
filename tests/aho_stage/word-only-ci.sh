#!/usr/bin/env bash
# GitHub-hosted disposable machine ONLY. Never access a production host, account or fixture env.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
cd "$(git rev-parse --show-toplevel)"
[[ "$(git rev-parse HEAD)" == "${GITHUB_SHA:?expected checked-out CI SHA}" ]]
tmp=$(mktemp -d)
project="poa_word_ci_${GITHUB_RUN_ID:?}_${GITHUB_RUN_ATTEMPT:?}"
export AHO_QA_APP_IMAGE=nocobase/nocobase:2.2.7
export AHO_QA_PG_IMAGE=postgres:14-alpine
export AHO_QA_APP_KEY=$(openssl rand -hex 32) AHO_QA_DB_PASSWORD=$(openssl rand -hex 16) AHO_QA_PASSWORD=$(openssl rand -hex 16) AHO_QA_SEAL_KEY=$(openssl rand -base64 32)
cp tests/aho_stage/{compose.yml,fixture.cjs} "$tmp/"
scripts/package_aho_word.sh "$tmp"
cp "$tmp"/kn-crm-plugin-aho-poa-*.tgz "$tmp/package.tgz"
dc(){ docker compose -p "$project" -f "$tmp/compose.yml" "$@"; }
trap 'dc down -v --remove-orphans >/dev/null; rm -rf -- "$tmp"' EXIT
dc up -d
dc exec -T app node /private-qa/fixture.cjs seed
dc exec -T pg psql -X -v ON_ERROR_STOP=1 -1 -U aho_fixture -d aho_fixture < plugins/aho-poa/up.sql
dc exec -T pg psql -X -v ON_ERROR_STOP=1 -1 -U aho_fixture -d aho_fixture <<'SQL'
INSERT INTO "dataSourcesRolesResources" (id,"dataSourceKey","roleName",name,"usingActionsConfig","createdAt","updatedAt") VALUES (771001,'main','aho','crm_employees',true,now(),now());
INSERT INTO "dataSourcesRolesResourcesActions" (id,"rolesResourceId",name,fields,"createdAt","updatedAt") VALUES (771002,771001,'view','["id","full_name","first_name","last_name","position","employment_type","status"]',now(),now());
INSERT INTO crm_hr_private(id,employee_id,passport,reg_address,"createdAt","updatedAt") SELECT 8801,id,'QA-WORD-ONLY-CANARY','QA-REG-ADDRESS-SELECTED',now(),now() FROM crm_employees WHERE full_name='QA Person One';
INSERT INTO crm_hr_private(id,employee_id,passport,reg_address,"createdAt","updatedAt") SELECT 8802,id,'QA-DIFFERENT-NOT-SELECTED','QA-REG-ADDRESS-OTHER',now(),now() FROM crm_employees WHERE full_name='QA Person Two';
INSERT INTO crm_hr_private(id,employee_id,passport,reg_address,"createdAt","updatedAt") SELECT 8803,id,'QA-POSITION-CANARY','QA-REG-ADDRESS-NO-POSITION',now(),now() FROM crm_employees WHERE full_name='QA No Position';
INSERT INTO crm_hr_private(id,employee_id,passport,reg_address,"createdAt","updatedAt") SELECT 8804,id,'QA-NO-ADDRESS-PASS-CANARY',NULL,now(),now() FROM crm_employees WHERE full_name='QA No Address';
SQL
dc cp plugins/aho-poa/synthetic-layout.json app:/tmp/poa-qa-layout.json
dc cp tests/aho_stage/privacy-log-check.cjs app:/tmp/poa-log-check.cjs
dc exec -T app node -e "const f=require('fs');const t=require('/tmp/poa-qa-layout.json');t.entityId=Number(f.readFileSync('/tmp/aho_qa_co'));t.lines=t.lines.map(l=>l.includes('{{passport}}')?l+' · {{regaddress}}':l);t.review={directProfile:{addressInWord:'registration',signerRole:'Учебный руководитель',scope:'Демонстрационное полномочие исключительно для испытания.',basis:'Учебное основание',place:'Учебный город',redelegation:'Недоступно в тесте',sourceRef:'fixture',complete:true},purposeTitle:'Учебная форма',sourceMatched:true,issuerLegalForm:'ООО'};const incomplete={...t,key:'fixture-incomplete',review:{preset:{scope:''},purposeTitle:'Учебный неполный макет',sourceMatched:true,issuerLegalForm:'ООО'}};f.mkdirSync('storage/kn-aho-poa',{recursive:true,mode:448});f.writeFileSync('storage/kn-aho-poa/layouts.json',JSON.stringify([t,incomplete]),{mode:384});f.writeFileSync('/tmp/poa-private-canary','QA-WORD-ONLY-CANARY',{mode:384});"
dc exec -T app yarn nocobase pm add /private-qa/plugin.tgz
dc exec -T app yarn nocobase pm enable @kn-crm/plugin-aho-poa
dc exec -T app node /private-qa/fixture.cjs test
[[ "$(dc exec -T pg psql -X -At -U aho_fixture -d aho_fixture -c "SELECT count(*) FROM kn_poa_template_versions")" == 0 ]]
dc exec -T app node /private-qa/fixture.cjs privacy
dc logs --no-log-prefix app | dc exec -T app node /tmp/poa-log-check.cjs
