# frozen_string_literal: true

require "rails_helper"
require_relative "dummy/db/demo_bss_seeds"

RSpec.describe "Synthetic BSS scenarios" do
  before { DemoBssSeeds.call }

  def october_commentary
    DemoBooking.joins(:demo_commentary_position)
      .where(status: "confirmed", booked_on: Date.new(2026, 10, 1)..Date.new(2026, 10, 31))
      .where(demo_commentary_positions: {product_type: "commentary"})
  end

  it "has a reproducible full-dataset ranking larger than one list page" do
    expect(DemoCustomer.count).to eq(9)
    expect(DemoCommentaryPosition.count).to eq(3)
    expect(DemoBooking.count).to eq(85)
    expect(october_commentary.count).to eq(80)
    expect(october_commentary.sum(:quantity)).to eq(1000)
    totals = october_commentary.group(:demo_customer_id).sum(:quantity)
    ranked = totals.sort_by { |id, quantity| [-quantity, DemoCustomer.find(id).code] }
    expect(ranked.first(5).map { |id, quantity| [DemoCustomer.find(id).code, quantity] }).to eq(
      [["DEMO-C01", 250], ["DEMO-C02", 200], ["DEMO-C03", 150], ["DEMO-C04", 100], ["DEMO-C05", 100]]
    )
    expect(ranked.drop(5).sum(&:last)).to eq(200)
    expect(DemoCustomer.find_by!(code: "DEMO-C09").demo_bookings).to be_empty
  end

  it "keeps customer identity distinct from labels and quantity distinct from revenue" do
    expect(DemoCustomer.where(name: "Atlas Media").count).to eq(2)
    cents = october_commentary.sum("quantity * unit_price_cents")
    expect(cents).to eq(12_400_000)
    revenue = october_commentary.group(:demo_customer_id).sum("quantity * unit_price_cents")
    expect(DemoCustomer.find(revenue.max_by(&:last).first).code).to eq("DEMO-C03")
  end

  it "can be seeded repeatedly without duplicate rows or deleting unrelated data" do
    other = DemoCustomer.create!(code: "LOCAL-CUSTOMER", name: "Local", account_manager: "Alex", region: "APAC")
    expect { DemoBssSeeds.call }.not_to change(DemoBooking, :count)
    expect(DemoCustomer.exists?(other.id)).to be(true)
    expect(DemoCustomer.count).to eq(10)
  end

  it "provides typed edit metadata and business validation for the form scenario" do
    user = User.create!(email: "demo-test@example.com", admin: true)
    WulinAgent::Catalog.reset!
    customer = DemoCustomer.find_by!(code: "DEMO-C01")
    spec = WulinAgent::ToolRegistry.find("update_record", user)
    form = WulinAgent::ApprovalForm.build(spec, {"controller" => "demo_customers", "id" => customer.id,
      "attributes" => {"payment_terms_days" => 30, "credit_limit_cents" => 5_000_000, "vip" => true}}, user: user)
    expect(form.dig("schema", "properties", "attributes", "properties", "payment_terms_days", "enum")).to eq([0, 15, 30, 60])
    expect(customer.update(payment_terms_days: 45, credit_limit_cents: -1)).to be(false)
    expect(customer.errors.attribute_names).to include(:payment_terms_days, :credit_limit_cents)
  end

  it "rejects stale writes instead of overwriting a concurrent customer edit" do
    original = DemoCustomer.find_by!(code: "DEMO-C01")
    stale = DemoCustomer.find(original.id)
    original.update!(account_manager: "Morgan")
    expect { stale.update!(payment_terms_days: 60) }.to raise_error(ActiveRecord::StaleObjectError)
  end

  it "exposes demo records through existing authorized grids" do
    user = User.create!(email: "demo-grid@example.com", admin: true)
    WulinAgent::Catalog.reset!
    result = WulinAgent::GridDispatcher.call("demo_bookings", "index", {count: 50, offset: 0}, user)
    expect(result).to include("total" => 85)
    expect(result["rows"].size).to eq(50)
    reader = User.create!(email: "demo-reader@example.com", admin: false)
    expect(WulinAgent::GridDispatcher.call("demo_bookings", "index", {}, reader)["error"]).to eq("unauthorized")
  end
end
