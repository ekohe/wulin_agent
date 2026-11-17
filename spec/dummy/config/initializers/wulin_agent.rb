# frozen_string_literal: true

WulinAgent.setup do |config|
  config.openui_enabled = true
  config.extra_tool_builders << ->(user) { DemoPurchaseAnalysis.tools(user) }
  config.extra_tool_builders << ->(user) { DemoCustomerEdit.tools(user) }
  # Resolve the class lazily so Rails development reloads do not retain it.
  config.edit_draft_adapters["demo_customer_edit"] = -> { DemoCustomerEdit }
  # config.temperature = 0.7
  # config.thinking_effort = "high"
  # config.list_records_default_omit_columns = {
  #   "articles" => %w[content content_org embedding]
  # }
  # config.list_records_text_max_chars = 500
  # config.list_records_debug_metadata = false
  # Grids may read params["agent_fields"] on index to SELECT only those columns.
end
