-- ============================================================
-- Migration 0002: Auth + Access tables
-- نکته: FK از users.greenhouse_id به greenhouses در 0003 اضافه می‌شود
-- ============================================================

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  display_name  varchar(150) NOT NULL,
  email         varchar(200),
  mobile        varchar(30),
  password_hash varchar(255) NOT NULL,
  status        user_status NOT NULL DEFAULT 'active',
  is_owner      boolean NOT NULL DEFAULT false,
  greenhouse_id uuid,
  last_login_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  CONSTRAINT chk_users_login_identity CHECK (email IS NOT NULL OR mobile IS NOT NULL)
);
CREATE INDEX idx_users_tenant_id ON users(tenant_id);
CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_users_greenhouse_id ON users(greenhouse_id);

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE user_identities (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  identity_type  identity_type NOT NULL,
  identity_value varchar(200) NOT NULL,
  is_verified    boolean NOT NULL DEFAULT false,
  verified_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_identities_global UNIQUE (identity_type, identity_value)
);
CREATE INDEX idx_user_identities_user_id ON user_identities(user_id);

CREATE TABLE roles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        varchar(100) NOT NULL,
  slug        varchar(100) NOT NULL,
  is_system   boolean NOT NULL DEFAULT false,
  description text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_roles_tenant_slug UNIQUE (tenant_id, slug)
);
CREATE INDEX idx_roles_tenant_id ON roles(tenant_id);

CREATE TRIGGER trg_roles_updated_at
BEFORE UPDATE ON roles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE permissions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key         varchar(120) NOT NULL UNIQUE,
  module      varchar(60) NOT NULL,
  action      varchar(60) NOT NULL,
  description text
);
CREATE INDEX idx_permissions_module ON permissions(module);

CREATE TABLE role_permissions (
  role_id       uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE user_permissions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  effect        permission_effect NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_permissions UNIQUE (user_id, permission_id)
);

CREATE TABLE auth_sessions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id          uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  refresh_token_hash varchar(255) NOT NULL,
  ip_address         inet,
  user_agent         text,
  device_name        varchar(120),
  expires_at         timestamptz NOT NULL,
  revoked_at         timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  last_seen_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_auth_sessions_user_id ON auth_sessions(user_id);
CREATE INDEX idx_auth_sessions_tenant_id ON auth_sessions(tenant_id);
CREATE INDEX idx_auth_sessions_expires_at ON auth_sessions(expires_at);
CREATE INDEX idx_auth_sessions_revoked_at ON auth_sessions(revoked_at);

CREATE TABLE login_attempts (
  id           bigserial PRIMARY KEY,
  tenant_id    uuid REFERENCES tenants(id) ON DELETE SET NULL,
  login_key    varchar(200) NOT NULL,
  ip_address   inet,
  success      boolean NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_login_attempts_login_key ON login_attempts(login_key);
CREATE INDEX idx_login_attempts_ip_address ON login_attempts(ip_address);
CREATE INDEX idx_login_attempts_attempted_at ON login_attempts(attempted_at);

CREATE TABLE password_reset_sms_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mobile     varchar(30) NOT NULL,
  code_hash  varchar(255) NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  request_ip inet,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_password_reset_sms_tokens_user_id ON password_reset_sms_tokens(user_id);
CREATE INDEX idx_password_reset_sms_tokens_mobile ON password_reset_sms_tokens(mobile);
CREATE INDEX idx_password_reset_sms_tokens_expires_at ON password_reset_sms_tokens(expires_at);

CREATE TABLE email_verifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email      varchar(200) NOT NULL,
  token_hash varchar(255) NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_email_verifications_user_id ON email_verifications(user_id);
CREATE INDEX idx_email_verifications_email ON email_verifications(email);
CREATE INDEX idx_email_verifications_expires_at ON email_verifications(expires_at);

CREATE TABLE impersonation_logs (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id  uuid REFERENCES platform_admins(id) ON DELETE SET NULL,
  tenant_id      uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  started_at     timestamptz NOT NULL DEFAULT now(),
  ended_at       timestamptz,
  ip_address     inet,
  user_agent     text
);
CREATE INDEX idx_impersonation_logs_tenant_id ON impersonation_logs(tenant_id);
CREATE INDEX idx_impersonation_logs_admin_user_id ON impersonation_logs(admin_user_id);
