-- Synthetic fixture only. No production data.
CREATE TABLE crm_employees(id bigint PRIMARY KEY, position varchar(255), department varchar(255), legal_entity_id bigint, extra_le_ids json, status varchar(255), employment_type varchar(255), hired_on date, started_on date, fired_on date, contract_until date,rate text,object_name text,work_schedule text,vacation_days integer,sout_id bigint,phone text,"updatedAt" timestamptz);
CREATE TABLE crm_hr_private(id bigint PRIMARY KEY,employee_id bigint,passport text,reg_address text,"updatedAt" timestamptz);
CREATE TABLE crm_legal_entities(id bigint PRIMARY KEY,name text);
CREATE TABLE crm_staff_positions(id bigint PRIMARY KEY,legal_entity_id bigint,position text,department text);
CREATE TABLE crm_readonly_users(user_id bigint PRIMARY KEY);
CREATE TABLE roles(name text PRIMARY KEY,strategy json);
CREATE TABLE "rolesUsers"("roleName" text,"userId" bigint);
CREATE TABLE "dataSourcesRolesResources"("dataSourceKey" text,"roleName" text,name text,"usingActionsConfig" boolean);
CREATE TABLE users(id bigint PRIMARY KEY,nickname text,username text);
INSERT INTO crm_legal_entities VALUES (10,'QA company A'),(20,'QA company B');
INSERT INTO crm_employees(id,position,department,legal_entity_id,extra_le_ids,status,employment_type,hired_on,started_on,rate,phone,"updatedAt") VALUES
(1,'QA old','QA depot',10,'[]','active','staff','2024-01-02','2024-01-08','1','QA-PHONE-PRIVATE',now()),
(2,'QA different company','QA other',20,'[]','active','staff',NULL,NULL,'1',NULL,now()),
(3,'QA candidate','QA depot',10,'[20]','active','staff',NULL,NULL,'1',NULL,now()),
(4,'QA missing company',NULL,NULL,'[]','active','external',NULL,NULL,'1',NULL,now()),
(5,'QA inactive',NULL,10,'[]','fired','staff',NULL,NULL,'1',NULL,now()),
(6,'QA same-company position','QA depot',10,'[]','active','self',NULL,NULL,'1',NULL,now());
INSERT INTO crm_hr_private VALUES (1,1,'QA-PASSPORT-CANARY','QA-HOME-CANARY',now());
INSERT INTO crm_staff_positions VALUES (1,10,'QA roster same','QA depot'),(2,20,'QA roster other','QA other');
INSERT INTO roles VALUES ('hr','{"actions":["view","create","update","destroy"]}'),('admin','{"actions":["view","create","update","destroy"]}'),('aho','{"actions":["view"]}'),('root','{}');
INSERT INTO users VALUES (101,'QA HR','qa_hr'),(102,'QA Admin','qa_admin'),(103,'QA AHO','qa_aho'),(104,'QA Root','qa_root');
INSERT INTO "rolesUsers" VALUES ('hr',101),('admin',102),('aho',103),('root',104);
