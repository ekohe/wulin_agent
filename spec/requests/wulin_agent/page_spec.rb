# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Agent page", type: :request do
  before { User.create!(email: "admin-#{SecureRandom.hex(4)}@example.com", admin: true) }

  it "renders inside the host layout, menu included" do
    get "/wulin_agent"

    expect(response).to have_http_status(:ok)
    expect(response.body).to include("wulin-agent-page")
    expect(response.body).to include("People")
  end
end

RSpec.describe "UI preview", type: :request do
  before { User.create!(email: "preview-#{SecureRandom.hex(4)}@example.com", admin: true) }

  it "renders a marked comparison page in test and development" do
    get "/wulin_agent/ui_preview"
    expect(response).to have_http_status(:ok)
    expect(response.body).to include('data-ui-preview="true"')
  end

  it "is unavailable in production" do
    allow(Rails).to receive(:env).and_return(ActiveSupport::StringInquirer.new("production"))
    get "/wulin_agent/ui_preview"
    expect(response).to have_http_status(:not_found)
  end
end
