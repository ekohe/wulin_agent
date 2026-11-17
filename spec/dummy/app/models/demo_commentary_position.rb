# frozen_string_literal: true

class DemoCommentaryPosition < ApplicationRecord
  PRODUCT_TYPES = %w[commentary advertising].freeze

  has_many :demo_bookings, dependent: :restrict_with_error

  validates :code, presence: true, uniqueness: true
  validates :name, :venue, presence: true
  validates :product_type, inclusion: {in: PRODUCT_TYPES}
end
