# frozen_string_literal: true

# Host-owned business adapter. Currency conversion, allowed fields, model rules
# and scoped locking stay here; the engine only manages the draft lifecycle.
class DemoCustomerEdit
  NAME = "demo_customer_edit"
  FIELDS = {
    "account_manager" => {"type" => "string", "title" => "Account manager"},
    "payment_terms_days" => {"type" => "integer", "title" => "Payment terms (days)", "enum" => DemoCustomer::PAYMENT_TERMS},
    "credit_limit" => {"type" => "string", "format" => "decimal", "title" => "Credit limit (CNY)", "description" => "Enter a CNY amount with up to two decimal places."},
    "region" => {"type" => "string", "title" => "Region", "enum" => DemoCustomer::REGIONS},
    "vip" => {"type" => "boolean", "title" => "VIP"}
  }.freeze

  def self.tools(user)
    return [] unless user&.admin?

    [WulinAgent::ToolSpec.new(name: "prepare_customer_change", controller: :host, operation: "prepare", mutating: false,
      description: "Prepare an editable customer change draft with old/new preview, validation and explicit user confirmation. " \
        "Use for changes to a demo customer's account manager, payment terms, CNY credit limit, region or VIP. " \
        "Only include fields the user requested. Does NOT update customer records; the user validates/confirms the form. " \
        "After preparing, acknowledge briefly; do not duplicate editable values in prose or tables. " \
        "Resolve customer_code through the demo_customers grid if needed. Money is a decimal CNY STRING, never cents or floating point.",
      params_schema: {properties: {customer_code: {type: "string", description: "Stable customer code, e.g. DEMO-C01."},
                                   changes: {type: "object", properties: FIELDS.deep_symbolize_keys, minProperties: 1}}, required: %w[customer_code changes]},
      callable: ->(params, actor) {
        prepare_tool(params, actor)
      })]
  end

  def self.prepare_tool(params, user)
    WulinAgent::EditDrafts.prepare(adapter: NAME, target: {"code" => params["customer_code"]}, values: params["changes"], user: user)
  rescue WulinAgent::EditDrafts::Invalid, WulinAgent::GridAccess::Error, ActiveRecord::RecordNotFound => e
    {"error" => e.message}
  end

  def self.authorize!(target:, user:)
    raise WulinAgent::GridAccess::Error, "This demo change requires an administrator." unless user&.admin?
    WulinAgent::GridAccess.authorize!(user, WulinAgent::GridAccess.find_grid!("demo_customers"), "update")
    DemoCustomer.find_by!(code: target.fetch("code"))
  end

  def self.with_target(target:, user:)
    record = authorize!(target: target, user: user)
    record.with_lock { yield record }
  end

  def self.prepare(target:, values:, user:)
    unless values.is_a?(Hash) && values.any? && (values.keys - FIELDS.keys).empty?
      raise WulinAgent::EditDrafts::Invalid, "Only supported customer fields may be proposed."
    end
    with_target(target: target, user: user) do |record|
      base = read_values(record).slice(*values.keys)
      {title: "Edit #{record.name} (#{record.code})", snapshot: {lock_version: record.lock_version},
       base_values: base, values: base.merge(values),
       form: {version: 1, schema: {type: "object", properties: FIELDS.slice(*values.keys), required: values.keys}}}
    end
  end

  def self.review(record:, values:, snapshot:)
    unless record.lock_version == snapshot.fetch("lock_version")
      raise WulinAgent::EditDrafts::Conflict, "This customer changed since the draft was prepared. Prepare a new draft to review current values."
    end
    errors, attributes = attributes_for(values)
    candidate = DemoCustomer.instantiate(record.attributes)
    candidate.assign_attributes(attributes)
    candidate.valid?
    candidate.errors.to_hash.each do |key, messages|
      field = (key.to_s == "credit_limit_cents") ? "credit_limit" : key.to_s
      errors[field] = messages
    end
    before = read_values(record)
    after = read_values(candidate)
    changes = values.keys.filter_map do |key|
      next unless FIELDS.key?(key)
      next if before[key] == after[key]
      {"field" => key, "label" => FIELDS.fetch(key).fetch("title"), "before" => before[key], "after" => after[key]}
    end
    {errors: errors, changes: changes}
  end

  def self.commit(record:, values:)
    errors, attributes = attributes_for(values)
    raise WulinAgent::EditDrafts::Invalid, "Invalid customer values." if errors.any?
    record.update!(attributes)
    {"message" => "Customer changes saved.", "customer_code" => record.code, "lock_version" => record.lock_version}
  end

  def self.attributes_for(values)
    errors = {}
    attributes = {}
    values.each do |key, value|
      if !FIELDS.key?(key)
        errors[key] = ["This field is not editable."]
      elsif key == "credit_limit"
        if value.is_a?(String) && value.match?(/\A\d{1,17}(?:\.\d{1,2})?\z/)
          whole, fraction = value.split(".")
          cents = whole.to_i * 100 + fraction.to_s.ljust(2, "0").to_i
          if cents <= 9_223_372_036_854_775_807
            attributes["credit_limit_cents"] = cents
          else
            errors[key] = ["Credit limit exceeds the supported amount."]
          end
        else
          errors[key] = ["Enter a non-negative CNY amount with at most two decimal places."]
        end
      elsif FIELDS[key]["enum"] && !FIELDS[key]["enum"].include?(value)
        errors[key] = ["Choose one of the available options."]
      elsif key == "vip" && value != true && value != false
        errors[key] = ["Choose true or false."]
      elsif key == "account_manager" && (!value.is_a?(String) || value.strip.empty?)
        errors[key] = ["Account manager cannot be blank."]
      else
        attributes[key] = value
      end
    end
    [errors, attributes]
  end

  def self.read_values(record)
    {"account_manager" => record.account_manager, "payment_terms_days" => record.payment_terms_days,
     "credit_limit" => format("%d.%02d", *record.credit_limit_cents.divmod(100)), "region" => record.region, "vip" => record.vip}
  end
end
