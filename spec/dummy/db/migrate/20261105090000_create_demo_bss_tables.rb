# frozen_string_literal: true

class CreateDemoBssTables < ActiveRecord::Migration[8.1]
  def change
    create_table :demo_customers do |t|
      t.string :code, null: false
      t.string :name, null: false
      t.string :account_manager, null: false
      t.string :region, null: false
      t.integer :payment_terms_days, null: false, default: 30
      t.bigint :credit_limit_cents, null: false, default: 0
      t.boolean :vip, null: false, default: false
      t.integer :lock_version, null: false, default: 0
      t.timestamps
    end
    add_index :demo_customers, :code, unique: true

    create_table :demo_commentary_positions do |t|
      t.string :code, null: false
      t.string :name, null: false
      t.string :product_type, null: false
      t.string :venue, null: false
      t.boolean :active, null: false, default: true
      t.timestamps
    end
    add_index :demo_commentary_positions, :code, unique: true

    create_table :demo_bookings do |t|
      t.string :code, null: false
      t.references :demo_customer, null: false, foreign_key: true
      t.references :demo_commentary_position, null: false, foreign_key: true
      t.date :booked_on, null: false
      t.string :status, null: false
      t.integer :quantity, null: false
      t.bigint :unit_price_cents, null: false
      t.string :currency, null: false, default: "CNY"
      t.integer :lock_version, null: false, default: 0
      t.timestamps
    end
    add_index :demo_bookings, :code, unique: true
    add_index :demo_bookings, [:status, :booked_on]
  end
end
