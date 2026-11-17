# frozen_string_literal: true

class DemoCommentaryPositionGrid < WulinMaster::Grid
  title "Demo Positions"
  model DemoCommentaryPosition

  column :code, editable: false
  column :name
  column :product_type, choices: DemoCommentaryPosition::PRODUCT_TYPES, editor: "SelectEditor"
  column :venue
  column :active

  load_default_actions
end
