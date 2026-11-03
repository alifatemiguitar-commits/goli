-- ============================================================
-- Migration 0003: Billing / Subscription / Payment tables
-- ============================================================

CREATE TABLE plans (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code           varchar(50) NOT NULL UNIQUE,
  name           varchar(100) NOT NULL,
  billing_period billing_period NOT NULL,
  price_amount   numeric(14,0) NOT NULL CHECK (price_amount >= 0),
  currency       varchar(10) NOT NULL DEFAULT 'IRR',
  is_active      boolean NOT NULL DEFAULT true,
  sort_order     integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_plans_is_active ON plans(is_active);

CREATE TRIGGER trg_plans_updated_at
BEFORE UPDATE ON plans
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE plan_features (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id       uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  feature_key   varchar(100) NOT NULL,
  feature_value varchar(100) NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_plan_features UNIQUE (plan_id, feature_key)
);

CREATE TABLE subscriptions (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id            uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id              uuid NOT NULL REFERENCES plans(id) ON DELETE RESTRICT,
  status               subscription_status NOT NULL DEFAULT 'trialing',
  starts_at            timestamptz NOT NULL,
  ends_at              timestamptz,
  trial_ends_at        timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  canceled_at          timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_subscriptions_tenant_id ON subscriptions(tenant_id);
CREATE INDEX idx_subscriptions_plan_id ON subscriptions(plan_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_subscriptions_ends_at ON subscriptions(ends_at);

CREATE TRIGGER trg_subscriptions_updated_at
BEFORE UPDATE ON subscriptions
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE subscription_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  feature_key     varchar(100) NOT NULL,
  resolved_value  varchar(100) NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_subscription_items_subscription_id ON subscription_items(subscription_id);

CREATE TABLE billing_invoices (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  invoice_no      varchar(50) NOT NULL UNIQUE,
  amount          numeric(14,0) NOT NULL CHECK (amount >= 0),
  currency        varchar(10) NOT NULL DEFAULT 'IRR',
  status          billing_invoice_status NOT NULL DEFAULT 'pending',
  due_at          timestamptz,
  paid_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_billing_invoices_tenant_id ON billing_invoices(tenant_id);
CREATE INDEX idx_billing_invoices_subscription_id ON billing_invoices(subscription_id);
CREATE INDEX idx_billing_invoices_status ON billing_invoices(status);

CREATE TABLE payments (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id            uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  billing_invoice_id   uuid NOT NULL REFERENCES billing_invoices(id) ON DELETE CASCADE,
  provider             payment_provider NOT NULL,
  amount               numeric(14,0) NOT NULL CHECK (amount >= 0),
  status               payment_status NOT NULL DEFAULT 'initiated',
  authority            varchar(120),
  ref_id               varchar(120),
  gateway_payload_json jsonb,
  paid_at              timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_payments_tenant_id ON payments(tenant_id);
CREATE INDEX idx_payments_billing_invoice_id ON payments(billing_invoice_id);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_payments_ref_id ON payments(ref_id);

CREATE TABLE payment_gateway_events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider        payment_provider NOT NULL,
  event_type      varchar(50) NOT NULL,
  authority       varchar(120),
  payload_json    jsonb NOT NULL,
  signature_valid boolean,
  processed_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_gateway_events_authority ON payment_gateway_events(authority);
CREATE INDEX idx_payment_gateway_events_processed_at ON payment_gateway_events(processed_at);

CREATE TABLE trial_grants (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  starts_at  timestamptz NOT NULL,
  ends_at    timestamptz NOT NULL,
  granted_by uuid REFERENCES platform_admins(id) ON DELETE SET NULL,
  reason     text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_trial_grants_tenant_id ON trial_grants(tenant_id);

CREATE TABLE coupons (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code            varchar(50) NOT NULL UNIQUE,
  discount_type   varchar(20) NOT NULL,
  discount_value  numeric(14,0) NOT NULL CHECK (discount_value >= 0),
  max_redemptions integer,
  expires_at      timestamptz,
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_coupons_is_active ON coupons(is_active);

CREATE TABLE coupon_redemptions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id       uuid NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  tenant_id       uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES subscriptions(id) ON DELETE SET NULL,
  redeemed_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_coupon_redemptions_coupon_id ON coupon_redemptions(coupon_id);
CREATE INDEX idx_coupon_redemptions_tenant_id ON coupon_redemptions(tenant_id);
CREATE INDEX idx_coupon_redemptions_subscription_id ON coupon_redemptions(subscription_id);
