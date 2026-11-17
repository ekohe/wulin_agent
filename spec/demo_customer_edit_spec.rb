# frozen_string_literal: true

require "rails_helper"
require_relative "dummy/db/demo_bss_seeds"

RSpec.describe "Durable customer edit drafts" do
  let(:admin) { User.create!(email: "draft-owner@example.com", admin: true) }
  let(:customer) { DemoCustomer.find_by!(code: "DEMO-C01") }

  before do
    DemoBssSeeds.call
    WulinAgent::Catalog.reset!
  end

  def prepare(values = {"account_manager" => "Draft Manager", "payment_terms_days" => 60, "credit_limit" => "12345.67"})
    result = WulinAgent::EditDrafts.prepare(adapter: DemoCustomerEdit::NAME, target: {"code" => customer.code}, values: values, user: admin)
    WulinAgent::EditDrafts.find(result["id"], user: admin)
  end

  def change(draft, action, values: draft.values, revision: draft.revision, user: admin)
    WulinAgent::EditDrafts.change(draft, action: action, values: values, revision: revision, user: user)
  end

  it "prepares only proposed fields with current values, units and typed options without a business write" do
    before = customer.attributes
    draft = prepare
    expect(customer.reload.attributes).to eq(before)
    expect(draft.base_values["account_manager"]).to eq(customer.account_manager)
    expect(draft.form.dig("schema", "properties").keys).to contain_exactly("account_manager", "payment_terms_days", "credit_limit")
    expect(draft.form.dig("schema", "properties", "credit_limit", "title")).to include("CNY")
    expect(draft.form.dig("schema", "properties", "payment_terms_days", "enum")).to eq([0, 15, 30, 60])
    expect(draft.values["credit_limit"]).to eq("12345.67")
  end

  it "persists invalid edits, returns field errors, then validates corrected values and commits once" do
    draft = prepare
    before = customer.attributes
    invalid = draft.values.merge("credit_limit" => "-1.00")
    change(draft, "save", values: invalid)
    reloaded = WulinAgent::EditDrafts.find(draft.public_id, user: admin)
    expect(reloaded.values).to eq(invalid)
    result = change(reloaded, "validate")
    expect(result["status"]).to eq("draft")
    expect(result.dig("field_errors", "credit_limit")).to be_present
    expect(customer.reload.attributes).to eq(before)
    result = change(reloaded, "validate", values: invalid.merge("credit_limit" => "12345.67"))
    expect(result["status"]).to eq("validated")
    expect(result["changes"].find { |c| c["field"] == "credit_limit" }).to include("after" => "12345.67")
    expect(customer.reload.attributes).to eq(before)
    committed = change(reloaded, "commit")
    expect(committed["status"]).to eq("committed")
    expect(customer.reload).to have_attributes(account_manager: "Draft Manager", payment_terms_days: 60, credit_limit_cents: 1_234_567)
    version = customer.lock_version
    expect(change(reloaded, "commit")).to eq(committed)
    expect(customer.reload.lock_version).to eq(version)
  end

  it "saves cleared enum/boolean fields, restores them and validates corrected values" do
    draft = prepare({"payment_terms_days" => 60, "vip" => false})
    before = customer.attributes
    saved = change(draft, "save", values: {"payment_terms_days" => nil, "vip" => nil})
    expect(saved["status"]).to eq("draft")
    restored = WulinAgent::EditDrafts.find(draft.public_id, user: admin)
    expect(WulinAgent::EditDrafts.read(restored, user: admin)["values"]).to eq("payment_terms_days" => nil, "vip" => nil)
    invalid = change(restored, "validate")
    expect(invalid["field_errors"].keys).to contain_exactly("payment_terms_days", "vip")
    expect(invalid["validated_revision"]).to be_nil
    expect { change(restored, "commit") }.to raise_error(WulinAgent::EditDrafts::Conflict)
    corrected = change(restored, "validate", values: {"payment_terms_days" => 0, "vip" => false})
    expect(corrected["status"]).to eq("validated")
    expect(corrected["values"]).to eq("payment_terms_days" => 0, "vip" => false)
    expect(customer.reload.attributes).to eq(before)
  end

  it "rejects stale draft revisions and requires validation of the exact saved revision" do
    draft = prepare
    expect { change(draft, "commit") }.to raise_error(WulinAgent::EditDrafts::Conflict, /Validate/)
    change(draft, "validate")
    change(draft, "save", values: draft.values.merge("account_manager" => "Newer Manager"))
    expect(draft.status).to eq("draft")
    expect { change(draft, "commit") }.to raise_error(WulinAgent::EditDrafts::Conflict, /Validate/)
    expect { change(draft, "save", revision: 0) }.to raise_error(WulinAgent::EditDrafts::Conflict, /another view/)
    expect(customer.reload.account_manager).not_to eq("Newer Manager")
  end

  it "checks record version at both preview and commit without overwriting concurrent edits" do
    draft = prepare
    change(draft, "validate")
    customer.update!(account_manager: "Changed Elsewhere")
    expect { change(draft, "commit") }.to raise_error(WulinAgent::EditDrafts::Conflict, /customer changed/)
    expect { change(draft, "validate") }.to raise_error(WulinAgent::EditDrafts::Conflict, /customer changed/)
    expect(customer.reload.account_manager).to eq("Changed Elsewhere")
  end

  it "rechecks permissions, isolates owners and refuses removed capabilities" do
    draft = prepare
    change(draft, "validate")
    reader = User.create!(email: "other-draft@example.com", admin: true)
    expect { WulinAgent::EditDrafts.find(draft.public_id, user: reader) }.to raise_error(ActiveRecord::RecordNotFound)
    expect { change(draft, "commit", user: reader) }.to raise_error(ActiveRecord::RecordNotFound)
    expect { WulinAgent::EditDrafts.read(draft, user: reader) }.to raise_error(ActiveRecord::RecordNotFound)
    admin.update!(admin: false)
    expect { change(draft, "commit") }.to raise_error(WulinAgent::GridAccess::Error)
    expect { WulinAgent::EditDrafts.read(draft, user: admin) }.to raise_error(WulinAgent::GridAccess::Error)
    admin.update!(admin: true)
    draft.update!(adapter: "removed_adapter")
    expect { change(draft, "commit") }.to raise_error(WulinAgent::EditDrafts::Unavailable)
  end

  it "keeps expiry and cancellation terminal and never writes the customer" do
    before = customer.attributes
    draft = prepare
    change(draft, "cancel")
    expect { change(draft, "validate") }.to raise_error(WulinAgent::EditDrafts::Conflict, /cancelled/)
    expired = prepare
    change(expired, "validate")
    expired.update!(expires_at: 1.second.ago)
    expect(WulinAgent::EditDrafts.read(expired, user: admin)["status"]).to eq("expired")
    expect { change(expired, "commit") }.to raise_error(WulinAgent::EditDrafts::Conflict, /expired/)
    expect(customer.reload.attributes).to eq(before)
  end

  it "rejects unsupported fields, ambiguous money and invalid typed options" do
    expect { prepare({"code" => "HIJACK"}) }.to raise_error(WulinAgent::EditDrafts::Invalid)
    draft = prepare
    expect { change(draft, "save", values: draft.values.merge("code" => "HIJACK")) }.to raise_error(WulinAgent::EditDrafts::Invalid)
    expect { change(draft, "save", values: {}) }.to raise_error(WulinAgent::EditDrafts::Invalid)
    result = change(draft, "validate", values: {"account_manager" => "", "credit_limit" => 123.45, "payment_terms_days" => "60"})
    expect(result["field_errors"].keys).to contain_exactly("account_manager", "credit_limit", "payment_terms_days")
  end

  it "preserves bigint money exactly beyond JavaScript safe integer cents" do
    draft = prepare({"credit_limit" => "90071992547409.93"})
    change(draft, "validate")
    expect(draft.status).to eq("validated")
    expect(draft.preview_changes.first["after"]).to eq("90071992547409.93")
    change(draft, "commit")
    expect(customer.reload.credit_limit_cents).to eq(9_007_199_254_740_993)
  end

  it "returns recoverable validation errors if a rule changes between preview and confirmation" do
    draft = prepare
    change(draft, "validate")
    original = DemoCustomerEdit.method(:review)
    allow(DemoCustomerEdit).to receive(:review) do |**args|
      original.call(**args).merge(errors: {"account_manager" => ["Manager is no longer available."]})
    end
    result = change(draft, "commit")
    expect(result["status"]).to eq("draft")
    expect(result["validated_revision"]).to be_nil
    expect(result.dig("field_errors", "account_manager")).to include("Manager is no longer available.")
    expect(customer.reload.account_manager).not_to eq("Draft Manager")
  end
end

RSpec.describe "Draft transaction failure" do
  it "rolls back a host write and draft transition together when persistence fails" do
    DemoBssSeeds.call
    WulinAgent::Catalog.reset!
    user = User.create!(email: "draft-atomic@example.com", admin: true)
    customer = DemoCustomer.find_by!(code: "DEMO-C01")
    result = WulinAgent::EditDrafts.prepare(adapter: DemoCustomerEdit::NAME, target: {"code" => customer.code},
      values: {"account_manager" => "Must Roll Back"}, user: user)
    draft = WulinAgent::EditDrafts.find(result["id"], user: user)
    WulinAgent::EditDrafts.change(draft, action: "validate", revision: 0, values: draft.values, user: user)
    original = DemoCustomerEdit.method(:commit)
    allow(DemoCustomerEdit).to receive(:commit) do |**args|
      original.call(**args)
      raise WulinAgent::EditDrafts::Invalid, "Simulated persistence failure"
    end
    expect {
      WulinAgent::EditDrafts.change(draft, action: "commit", revision: 1, user: user)
    }.to raise_error(WulinAgent::EditDrafts::Invalid)
    expect(customer.reload.account_manager).not_to eq("Must Roll Back")
    expect(draft.reload.status).to eq("validated")
  end
end

RSpec.describe "Draft replay resolution" do
  it "replaces an original tool snapshot with committed state and hides it after access is revoked" do
    DemoBssSeeds.call
    WulinAgent::Catalog.reset!
    user = User.create!(email: "draft-replay@example.com", admin: true)
    original = WulinAgent::EditDrafts.prepare(adapter: DemoCustomerEdit::NAME, target: {"code" => "DEMO-C09"},
      values: {"account_manager" => "Latest Manager"}, user: user)
    draft = WulinAgent::EditDrafts.find(original["id"], user: user)
    WulinAgent::EditDrafts.change(draft, action: "validate", revision: 0, values: draft.values, user: user)
    WulinAgent::EditDrafts.change(draft, action: "commit", revision: 1, user: user)
    current = WulinAgent::EditDrafts.current_result(original, user: user)
    expect(current["status"]).to eq("committed")
    expect(current.dig("result", "message")).to eq("Customer changes saved.")
    user.update!(admin: false)
    expect(WulinAgent::EditDrafts.current_result(original, user: user)).to include("status" => "unavailable")
    expect(WulinAgent::EditDrafts.current_result(original, user: user)).not_to have_key("values")
  end
end
