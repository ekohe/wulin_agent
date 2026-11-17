# frozen_string_literal: true

class DemoCustomer < ApplicationRecord
  PAYMENT_TERMS = [0, 15, 30, 60].freeze
  REGIONS = %w[APAC EMEA Americas].freeze

  has_many :demo_bookings, dependent: :restrict_with_error

  validates :code, presence: true, uniqueness: true
  validates :name, :account_manager, presence: true
  validates :region, inclusion: {in: REGIONS}
  validates :payment_terms_days, inclusion: {in: PAYMENT_TERMS}
  validates :credit_limit_cents, numericality: {only_integer: true, greater_than_or_equal_to: 0}
  validates :vip, inclusion: {in: [true, false]}
end
