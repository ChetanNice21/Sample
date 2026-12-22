// Type-only list of namespaces: gives typed keys for t("ns:key"). Add one line per new locales/en/<ns>.json.
import type auth from "../locales/en/auth.json";
import type common from "../locales/en/common.json";
import type shared from "../locales/en/shared.json";
import type customer from "../locales/en/customer.json";
import type join from "../locales/en/join.json";
import type customers from "../locales/en/customers.json";
import type setup from "../locales/en/setup.json";
import type owner from "../locales/en/owner.json";
import type billing from "../locales/en/billing.json";
import type backup from "../locales/en/backup.json";
import type dashboard from "../locales/en/dashboard.json";
import type today from "../locales/en/today.json";
import type staff from "../locales/en/staff.json";
import type offers from "../locales/en/offers.json";
import type settings from "../locales/en/settings.json";

export interface Resources {
  common: typeof common;
  auth: typeof auth;
  shared: typeof shared;
  customer: typeof customer;
  join: typeof join;
  customers: typeof customers;
  setup: typeof setup;
  owner: typeof owner;
  billing: typeof billing;
  backup: typeof backup;
  dashboard: typeof dashboard;
  today: typeof today;
  staff: typeof staff;
  offers: typeof offers;
  settings: typeof settings;
}
