# frozen_string_literal: true

require "rails_helper"
require_relative "../../dummy/db/demo_bss_seeds"

RSpec.describe WulinAgent::EditDraftsController, type: :controller do
  routes { Rails.application.routes }
  let(:user) { User.create!(email: "draft-controller@example.com", admin: true) }
  let(:draft) do
    WulinAgent::EditDrafts.prepare(adapter: DemoCustomerEdit::NAME, target: {"code" => "DEMO-C01"},
      values: {"account_manager" => "Test Manager"}, user: user)
  end

  before do
    DemoBssSeeds.call
    WulinAgent::Catalog.reset!
    allow(controller).to receive(:current_user).and_return(user)
  end

  it "requires sign-in and ownership for reads and writes" do
    id = draft["id"]
    allow(controller).to receive(:current_user).and_return(nil)
    get :show, params: {id: id}
    expect(response).to have_http_status(:unauthorized)
    other = User.create!(email: "draft-stranger@example.com", admin: true)
    allow(controller).to receive(:current_user).and_return(other)
    expect { patch :update, params: {id: id, draft_action: "commit", revision: 0}, as: :json }.to raise_error(ActiveRecord::RecordNotFound)
  end

  it "saves, reloads and previews a draft without writing the business record" do
    id = draft["id"]
    original = DemoCustomer.find_by!(code: "DEMO-C01").account_manager
    patch :update, params: {id: id, draft_action: "save", revision: 0, values: {account_manager: "Saved Draft Manager"}}, as: :json
    expect(response).to have_http_status(:ok)
    get :show, params: {id: id}
    expect(response.parsed_body.dig("values", "account_manager")).to eq("Saved Draft Manager")
    expect(response.headers["Cache-Control"]).to include("no-store")
    patch :update, params: {id: id, draft_action: "validate", revision: 1, values: {account_manager: "Saved Draft Manager"}}, as: :json
    expect(response.parsed_body["status"]).to eq("validated")
    expect(DemoCustomer.find_by!(code: "DEMO-C01").account_manager).to eq(original)
    patch :update, params: {id: id, draft_action: "commit", revision: 2}, as: :json
    expect(response.parsed_body["status"]).to eq("committed")
    expect(DemoCustomer.find_by!(code: "DEMO-C01").account_manager).to eq("Saved Draft Manager")
  end

  it "returns conflicts for unvalidated confirmations and rejects altered fields" do
    id = draft["id"]
    patch :update, params: {id: id, draft_action: "commit", revision: 0}, as: :json
    expect(response).to have_http_status(:conflict)
    patch :update, params: {id: id, draft_action: "save", revision: 0, values: {account_manager: "M", id: 9}}, as: :json
    expect(response).to have_http_status(:unprocessable_entity)
  end
end
