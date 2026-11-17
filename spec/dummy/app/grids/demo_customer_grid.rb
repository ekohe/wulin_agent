# frozen_string_literal: true

class DemoCustomerGrid < WulinMaster::Grid
  title "Demo Customers"
  model DemoCustomer

  column :code, editable: false
  column :name
  column :account_manager
  column :region, choices: DemoCustomer::REGIONS, editor: "SelectEditor"
  column :payment_terms_days, choices: DemoCustomer::PAYMENT_TERMS, editor: "SelectEditor"
  column :credit_limit_cents
  column :vip

  load_default_actions
end
