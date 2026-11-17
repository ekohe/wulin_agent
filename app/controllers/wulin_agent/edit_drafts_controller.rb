# frozen_string_literal: true

module WulinAgent
  class EditDraftsController < ApplicationController
    before_action :require_current_user!
    rescue_from EditDrafts::Conflict, with: :conflict
    rescue_from EditDrafts::Invalid, with: :invalid
    rescue_from EditDrafts::Unavailable, with: :unavailable
    rescue_from GridAccess::Error, EditDrafts::Forbidden, with: :forbidden
    before_action { response.headers["Cache-Control"] = "no-store" }

    def show
      render json: EditDrafts.read(owned_draft, user: current_user)
    end

    def update
      raw = params[:values]
      values = raw.respond_to?(:to_unsafe_h) ? raw.to_unsafe_h : raw
      render json: EditDrafts.change(owned_draft, action: params[:draft_action].to_s,
        revision: params[:revision], values: values, user: current_user)
    end

    private

    def owned_draft
      EditDrafts.find(params[:id], user: current_user)
    end

    def require_current_user!
      head :unauthorized unless current_user
    end

    def conflict(error)
      render json: {error: error.message}, status: :conflict
    end

    def invalid(error)
      render json: {error: error.message}, status: :unprocessable_entity
    end

    def unavailable(error)
      render json: {error: error.message}, status: :service_unavailable
    end

    def forbidden(error)
      render json: {error: error.message}, status: :forbidden
    end
  end
end
