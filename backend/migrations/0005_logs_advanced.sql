-- ============================================================
-- Migration 0005: Logs / Exports / Backups
-- + Partial Unique Indexes (Production)
-- + Performance Indexes
-- ============================================================

CREATE TABLE audit_logs (
  id            bigserial PRIMARY KEY,
  tenant_id     uuid REFERENCES tenants(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action        varchar(100) NOT NULL,
  entity_type   varchar(60) NOT NULL,
  entity_id     uuid,
  before_json   jsonb,
  after_json    jsonb,
  ip_address    inet,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_logs_tenant_id ON audit_logs(tenant_id);
CREATE INDEX idx_audit_logs_actor_user_id ON audit_logs(actor_user_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

CREATE TABLE sms_messages (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid REFERENCES tenants(id) ON DELETE SET NULL,
  user_id           uuid REFERENCES users(id) ON DELETE SET NULL,
  mobile            varchar(30) NOT NULL,
  template_code     varchar(60) NOT NULL,
  payload_json      jsonb NOT NULL,
  status            sms_status NOT NULL DEFAULT 'queued',
  provider_response jsonb,
  sent_at           timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sms_messages_tenant_id ON sms_messages(tenant_id);
CREATE INDEX idx_sms_messages_user_id ON sms_messages(user_id);
CREATE INDEX idx_sms_messages_mobile ON sms_messages(mobile);
CREATE INDEX idx_sms_messages_status ON sms_messages(status);

CREATE TABLE report_exports (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  export_type  varchar(50) NOT NULL,
  filters_json jsonb NOT NULL,
  file_path    text,
  status       export_status NOT NULL DEFAULT 'pending',
  created_by   uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at   timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX idx_report_exports_tenant_id ON report_exports(tenant_id);
CREATE INDEX idx_report_exports_status ON report_exports(status);

CREATE TABLE system_events (
  id           bigserial PRIMARY KEY,
  tenant_id    uuid REFERENCES tenants(id) ON DELETE SET NULL,
  event_type   varchar(80) NOT NULL,
  payload_json jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_system_events_tenant_id ON system_events(tenant_id);
CREATE INDEX idx_system_events_event_type ON system_events(event_type);
CREATE INDEX idx_system_events_created_at ON system_events(created_at);

CREATE TABLE backups (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  scope        varchar(30) NOT NULL,
  storage_path text NOT NULL,
  status       varchar(20) NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_backups_tenant_id ON backups(tenant_id);
CREATE INDEX idx_backups_status ON backups(status);

-- ---------- Partial Unique Indexes (Production) ----------

CREATE UNIQUE INDEX uq_users_tenant_email_active
  ON users(tenant_id, lower(email))
  WHERE email IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_users_tenant_mobile_active
  ON users(tenant_id, mobile)
  WHERE mobile IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_greenhouses_tenant_name_active
  ON greenhouses(tenant_id, lower(name))
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_products_tenant_sku_active
  ON products(tenant_id, sku)
  WHERE sku IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_customers_tenant_phone_active
  ON customers(tenant_id, phone)
  WHERE phone IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_payments_authority
  ON payments(authority)
  WHERE authority IS NOT NULL;

-- ---------- Performance Indexes ----------

CREATE INDEX idx_inventory_balances_lookup
  ON inventory_balances(tenant_id, product_id, greenhouse_id);

CREATE INDEX idx_sale_invoices_tenant_date_desc
  ON sale_invoices(tenant_id, invoice_date DESC);

CREATE INDEX idx_stock_ins_tenant_date_desc
  ON stock_ins(tenant_id, entry_date DESC);

CREATE INDEX idx_customer_checks_tenant_status_due
  ON customer_checks(tenant_id, status, due_date);

CREATE INDEX idx_credit_payments_tenant_customer_date
  ON credit_payments(tenant_id, customer_id, payment_date DESC);

CREATE INDEX idx_auth_sessions_user_revoked_expires
  ON auth_sessions(user_id, revoked_at, expires_at);
