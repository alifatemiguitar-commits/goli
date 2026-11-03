-- ============================================================
-- Migration 0001: Enums + utility function + platform admins
-- + core SaaS tables
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE platform_admin_status AS ENUM ('active','disabled');
CREATE TYPE tenant_status AS ENUM ('trialing','active','past_due','suspended','closed');
CREATE TYPE user_status AS ENUM ('active','disabled','locked','invited');
CREATE TYPE identity_type AS ENUM ('email','mobile');
CREATE TYPE permission_effect AS ENUM ('allow','deny');
CREATE TYPE billing_period AS ENUM ('monthly','yearly','lifetime');
CREATE TYPE subscription_status AS ENUM ('trialing','active','past_due','expired','canceled');
CREATE TYPE billing_invoice_status AS ENUM ('pending','paid','failed','voided');
CREATE TYPE payment_provider AS ENUM ('zarinpal');
CREATE TYPE payment_status AS ENUM ('initiated','pending_gateway','callback_received','verifying','paid','failed','canceled','expired');
CREATE TYPE greenhouse_status AS ENUM ('active','inactive');
CREATE TYPE customer_type AS ENUM ('cash','credit','mixed');
CREATE TYPE check_status AS ENUM ('received','deposited','cleared','bounced','returned');
CREATE TYPE export_status AS ENUM ('pending','processing','completed','failed');
CREATE TYPE sms_status AS ENUM ('queued','sent','delivered','failed');

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------- Platform admins (سوپرادمین) ----------

CREATE TABLE platform_admins (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         varchar(200) NOT NULL UNIQUE,
  mobile        varchar(30) UNIQUE,
  display_name  varchar(150) NOT NULL,
  password_hash varchar(255) NOT NULL,
  status        platform_admin_status NOT NULL DEFAULT 'active',
  last_login_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_platform_admins_updated_at
BEFORE UPDATE ON platform_admins
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------- Core SaaS ----------

CREATE TABLE tenants (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          varchar(80) NOT NULL UNIQUE,
  store_name    varchar(200) NOT NULL CHECK (length(trim(store_name)) > 0),
  owner_name    varchar(150),
  status        tenant_status NOT NULL DEFAULT 'trialing',
  trial_ends_at timestamptz,
  activated_at  timestamptz,
  suspended_at  timestamptz,
  closed_at     timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);
CREATE INDEX idx_tenants_status ON tenants(status);
CREATE INDEX idx_tenants_trial_ends_at ON tenants(trial_ends_at);

CREATE TRIGGER trg_tenants_updated_at
BEFORE UPDATE ON tenants
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE tenant_profiles (
  tenant_id   uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  brand_name  varchar(200),
  phone       varchar(30),
  email       varchar(200),
  national_id varchar(30),
  address     text,
  timezone    varchar(60) NOT NULL DEFAULT 'Asia/Tehran',
  locale      varchar(20) NOT NULL DEFAULT 'fa-IR',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_tenant_profiles_phone ON tenant_profiles(phone);
CREATE INDEX idx_tenant_profiles_email ON tenant_profiles(email);

CREATE TRIGGER trg_tenant_profiles_updated_at
BEFORE UPDATE ON tenant_profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE tenant_settings (
  tenant_id      uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  currency       varchar(10) NOT NULL DEFAULT 'IRR',
  theme          varchar(20) NOT NULL DEFAULT 'light',
  profit_percent numeric(5,2) NOT NULL DEFAULT 2.00,
  options_json   jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_tenant_settings_updated_at
BEFORE UPDATE ON tenant_settings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE tenant_feature_overrides (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  feature_key   varchar(100) NOT NULL,
  is_enabled    boolean NOT NULL,
  feature_value varchar(100),
  reason        text,
  expires_at    timestamptz,
  created_by    uuid REFERENCES platform_admins(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_tenant_feature_override UNIQUE (tenant_id, feature_key)
);
CREATE INDEX idx_tenant_feature_overrides_tenant_id ON tenant_feature_overrides(tenant_id);
