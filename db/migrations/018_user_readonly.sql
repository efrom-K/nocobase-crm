CREATE TABLE crm_readonly_users (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
);
