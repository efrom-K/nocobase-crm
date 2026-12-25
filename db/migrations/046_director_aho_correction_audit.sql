-- Private append-only audit for narrowly authorized director AHO workflow actions.
-- This is intentionally not registered as a NocoBase collection and no role gains
-- a raw create/update/destroy or audit-table permission.
CREATE TABLE crm_director_aho_audit (
  id bigserial PRIMARY KEY,
  entity text NOT NULL CHECK (entity IN ('expense','skud_mark')),
  entity_id bigint NOT NULL,
  actor_id bigint NOT NULL,
  action text NOT NULL,
  before_state jsonb NOT NULL,
  after_state jsonb NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX crm_director_aho_audit_entity_idx ON crm_director_aho_audit (entity,entity_id,occurred_at);
