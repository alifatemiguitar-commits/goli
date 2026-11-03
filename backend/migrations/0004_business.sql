-- ============================================================
-- Migration 0004: Business tables
-- + FK users.greenhouse_id -> greenhouses
-- ============================================================

CREATE TABLE greenhouses (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name             varchar(150) NOT NULL,
  contact_name     varchar(150),
  phone            varchar(30),
  telegram_chat_id varchar(100),
  bale_chat_id     varchar(100),
  status           greenhouse_status NOT NULL DEFAULT 'active',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz
);
CREATE INDEX idx_greenhouses_tenant_id ON greenhouses(tenant_id);

CREATE TRIGGER trg_greenhouses_updated_at
BEFORE UPDATE ON greenhouses
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE users
  ADD CONSTRAINT fk_users_greenhouse_id
  FOREIGN KEY (greenhouse_id) REFERENCES greenhouses(id) ON DELETE SET NULL;

CREATE TABLE products (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name       varchar(150) NOT NULL,
  sku        varchar(60),
  unit       varchar(20) NOT NULL,
  category   varchar(100),
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX idx_products_tenant_id ON products(tenant_id);
CREATE INDEX idx_products_name ON products(name);

CREATE TRIGGER trg_products_updated_at
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE stock_ins (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  greenhouse_id uuid NOT NULL REFERENCES greenhouses(id) ON DELETE RESTRICT,
  entry_date    date NOT NULL,
  entry_time    time,
  description   text,
  created_by    uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_stock_ins_tenant_date ON stock_ins(tenant_id, entry_date);
CREATE INDEX idx_stock_ins_greenhouse_id ON stock_ins(greenhouse_id);

CREATE TRIGGER trg_stock_ins_updated_at
BEFORE UPDATE ON stock_ins
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE stock_in_items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_in_id uuid NOT NULL REFERENCES stock_ins(id) ON DELETE CASCADE,
  product_id  uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  qty         numeric(14,3) NOT NULL CHECK (qty > 0),
  unit_cost   numeric(14,0) NOT NULL CHECK (unit_cost >= 0),
  notes       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_stock_in_items_stock_in_id ON stock_in_items(stock_in_id);
CREATE INDEX idx_stock_in_items_product_id ON stock_in_items(product_id);

CREATE TABLE wastages (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  product_id    uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  greenhouse_id uuid REFERENCES greenhouses(id) ON DELETE SET NULL,
  qty           numeric(14,3) NOT NULL CHECK (qty > 0),
  wastage_date  date NOT NULL,
  reason        text,
  created_by    uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_wastages_tenant_date ON wastages(tenant_id, wastage_date);
CREATE INDEX idx_wastages_product_id ON wastages(product_id);

CREATE TABLE inventory_balances (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  product_id    uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  greenhouse_id uuid REFERENCES greenhouses(id) ON DELETE SET NULL,
  qty_on_hand   numeric(14,3) NOT NULL DEFAULT 0,
  avg_cost      numeric(14,0) NOT NULL DEFAULT 0,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_inventory_balances UNIQUE (tenant_id, product_id, greenhouse_id)
);

CREATE TRIGGER trg_inventory_balances_updated_at
BEFORE UPDATE ON inventory_balances
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE customers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name          varchar(150) NOT NULL,
  phone         varchar(30),
  customer_type customer_type NOT NULL DEFAULT 'cash',
  credit_limit  numeric(14,0) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
  notes         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);
CREATE INDEX idx_customers_tenant_id ON customers(tenant_id);
CREATE INDEX idx_customers_phone ON customers(phone);
CREATE INDEX idx_customers_name ON customers(name);

CREATE TRIGGER trg_customers_updated_at
BEFORE UPDATE ON customers
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE customer_balances (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
  debt_amount numeric(14,0) NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_customer_balances_tenant_id ON customer_balances(tenant_id);

CREATE TRIGGER trg_customer_balances_updated_at
BEFORE UPDATE ON customer_balances
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE sale_invoices (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_no      varchar(50) NOT NULL,
  customer_id     uuid REFERENCES customers(id) ON DELETE SET NULL,
  invoice_date    date NOT NULL,
  invoice_time    time,
  subtotal_amount numeric(14,0) NOT NULL CHECK (subtotal_amount >= 0),
  discount_amount numeric(14,0) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount    numeric(14,0) NOT NULL CHECK (total_amount >= 0),
  notes           text,
  created_by      uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz,
  CONSTRAINT uq_sale_invoices_tenant_invoice_no UNIQUE (tenant_id, invoice_no)
);
CREATE INDEX idx_sale_invoices_tenant_date ON sale_invoices(tenant_id, invoice_date);
CREATE INDEX idx_sale_invoices_customer_id ON sale_invoices(customer_id);
CREATE INDEX idx_sale_invoices_created_by ON sale_invoices(created_by);

CREATE TRIGGER trg_sale_invoices_updated_at
BEFORE UPDATE ON sale_invoices
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE sale_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_invoice_id uuid NOT NULL REFERENCES sale_invoices(id) ON DELETE CASCADE,
  product_id      uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  greenhouse_id   uuid REFERENCES greenhouses(id) ON DELETE SET NULL,
  qty             numeric(14,3) NOT NULL CHECK (qty > 0),
  unit_price      numeric(14,0) NOT NULL CHECK (unit_price >= 0),
  line_total      numeric(14,0) NOT NULL CHECK (line_total >= 0),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sale_items_sale_invoice_id ON sale_items(sale_invoice_id);
CREATE INDEX idx_sale_items_product_id ON sale_items(product_id);

CREATE TABLE card_readers (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name       varchar(120) NOT NULL,
  bank_name  varchar(100),
  serial_no  varchar(100),
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_card_readers_tenant_id ON card_readers(tenant_id);

CREATE TRIGGER trg_card_readers_updated_at
BEFORE UPDATE ON card_readers
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE bank_cards (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title      varchar(120) NOT NULL,
  masked_pan varchar(30),
  bank_name  varchar(100),
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_bank_cards_tenant_id ON bank_cards(tenant_id);

CREATE TRIGGER trg_bank_cards_updated_at
BEFORE UPDATE ON bank_cards
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE sale_payment_splits (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_invoice_id uuid NOT NULL REFERENCES sale_invoices(id) ON DELETE CASCADE,
  payment_method  varchar(30) NOT NULL,
  amount          numeric(14,0) NOT NULL CHECK (amount >= 0),
  card_reader_id  uuid REFERENCES card_readers(id) ON DELETE SET NULL,
  bank_card_id    uuid REFERENCES bank_cards(id) ON DELETE SET NULL,
  reference_no    varchar(80),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sale_payment_splits_sale_invoice_id ON sale_payment_splits(sale_invoice_id);

CREATE TABLE credit_payments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id    uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  amount         numeric(14,0) NOT NULL CHECK (amount > 0),
  payment_date   date NOT NULL,
  payment_method varchar(30) NOT NULL,
  notes          text,
  created_by     uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_credit_payments_tenant_date ON credit_payments(tenant_id, payment_date);
CREATE INDEX idx_credit_payments_customer_id ON credit_payments(customer_id);

CREATE TABLE customer_checks (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  amount     numeric(14,0) NOT NULL CHECK (amount > 0),
  due_date   date NOT NULL,
  status     check_status NOT NULL DEFAULT 'received',
  bank_name  varchar(100),
  serial_no  varchar(100),
  notes      text,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_customer_checks_tenant_due_date ON customer_checks(tenant_id, due_date);
CREATE INDEX idx_customer_checks_status ON customer_checks(status);
CREATE INDEX idx_customer_checks_customer_id ON customer_checks(customer_id);

CREATE TRIGGER trg_customer_checks_updated_at
BEFORE UPDATE ON customer_checks
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE transport_costs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  cost_date   date NOT NULL,
  amount      numeric(14,0) NOT NULL CHECK (amount >= 0),
  description text,
  created_by  uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_transport_costs_tenant_date ON transport_costs(tenant_id, cost_date);

CREATE TABLE daily_accounting_closures (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  closure_date    date NOT NULL,
  cash_total      numeric(14,0) NOT NULL DEFAULT 0,
  card_total      numeric(14,0) NOT NULL DEFAULT 0,
  credit_total    numeric(14,0) NOT NULL DEFAULT 0,
  check_total     numeric(14,0) NOT NULL DEFAULT 0,
  transport_total numeric(14,0) NOT NULL DEFAULT 0,
  closed_by       uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_daily_accounting_closures UNIQUE (tenant_id, closure_date)
);
