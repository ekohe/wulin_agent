# frozen_string_literal: true

class DemoBookingGrid < WulinMaster::Grid
  title "Demo Bookings"
  model DemoBooking

  column :code, editable: false
  column :demo_customer_id
  column :demo_commentary_position_id
  column :booked_on
  column :status, choices: DemoBooking::STATUSES, editor: "SelectEditor"
  column :quantity
  column :unit_price_cents
  column :currency, editable: false

  load_default_actions
end
