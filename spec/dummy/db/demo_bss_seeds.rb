# frozen_string_literal: true

# Synthetic fixture, independent of the engine and real BSS integrations.
# Re-running restores these DEMO-* records to their baseline; unrelated rows stay intact.
module DemoBssSeeds
  CUSTOMERS = [
    ["DEMO-C01", "Atlas Media", 250, 10_000],
    ["DEMO-C02", "Beacon Sports", 200, 12_000],
    ["DEMO-C03", "Cedar Broadcast", 150, 20_000],
    ["DEMO-C04", "Delta Live", 100, 15_000],
    ["DEMO-C05", "Evergreen TV", 100, 10_000],
    ["DEMO-C06", "Frontier Network", 80, 10_000],
    ["DEMO-C07", "Galaxy Radio", 70, 10_000],
    ["DEMO-C08", "Atlas Media", 50, 10_000],
    ["DEMO-C09", "Harbor Streaming", 0, 10_000]
  ].freeze

  def self.call
    ApplicationRecord.transaction do
      north = position("DEMO-P01", "North commentary desk", "commentary")
      south = position("DEMO-P02", "South commentary desk", "commentary")
      advertising = position("DEMO-P03", "Advertising panel", "advertising")

      CUSTOMERS.each_with_index do |(code, name, quantity, price), index|
        customer = DemoCustomer.find_or_initialize_by(code: code)
        customer.update!(name: name, account_manager: %w[Alex Sam Morgan][index % 3],
          region: DemoCustomer::REGIONS[index % 3], payment_terms_days: 30,
          credit_limit_cents: 5_000_000, vip: index < 3)
        next if quantity.zero?

        10.times do |day|
          booking("#{code}-OCT-#{day + 1}", customer, day.even? ? north : south,
            Date.new(2026, 10, day + 1), "confirmed", quantity / 10, price)
        end
      end

      customer = DemoCustomer.find_by!(code: "DEMO-C01")
      %w[draft cancelled refunded].each_with_index do |status, index|
        booking("DEMO-EXCLUDED-#{status}", customer, north, Date.new(2026, 10, 15), status, 900 + index, 10_000)
      end
      booking("DEMO-EXCLUDED-AD", customer, advertising, Date.new(2026, 10, 15), "confirmed", 800, 10_000)
      booking("DEMO-EXCLUDED-SEP", customer, north, Date.new(2026, 9, 30), "confirmed", 700, 10_000)
    end
  end

  def self.position(code, name, product_type)
    record = DemoCommentaryPosition.find_or_initialize_by(code: code)
    record.update!(name: name, product_type: product_type, venue: "Demo Arena", active: true)
    record
  end

  def self.booking(code, customer, position, date, status, quantity, price)
    record = DemoBooking.find_or_initialize_by(code: code)
    record.update!(demo_customer: customer, demo_commentary_position: position,
      booked_on: date, status: status, quantity: quantity, unit_price_cents: price, currency: "CNY")
  end
end
