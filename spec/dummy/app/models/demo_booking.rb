# frozen_string_literal: true

class DemoBooking < ApplicationRecord
  STATUSES = %w[draft confirmed cancelled refunded].freeze

  belongs_to :demo_customer
  belongs_to :demo_commentary_position

  validates :code, presence: true, uniqueness: true
  validates :booked_on, presence: true
  validates :status, inclusion: {in: STATUSES}
  validates :quantity, numericality: {only_integer: true, greater_than: 0}
  validates :unit_price_cents, numericality: {only_integer: true, greater_than_or_equal_to: 0}
  validates :currency, inclusion: {in: ["CNY"]}
end
