# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::AnalysisSnapshot do
  self.use_transactional_tests = false

  it "starts a repeatable-read snapshot when no outer transaction exists" do
    connection = ActiveRecord::Base.connection
    expect(connection.transaction_open?).to be(false)
    described_class.read(connection) do |consistency|
      expect(consistency).to eq("repeatable_read")
      expect(connection.select_value("SHOW transaction_isolation")).to eq("repeatable read")
    end
    expect(connection.transaction_open?).to be(false)
  end

  it "reuses only repeatable-read or serializable outer transactions" do
    connection = ActiveRecord::Base.connection
    %i[repeatable_read serializable].each do |isolation|
      connection.transaction(isolation: isolation) do
        described_class.read(connection) { |consistency| expect(consistency).to eq(isolation.to_s) }
      end
    end
  end

  it "refuses read-committed without running analysis or upgrading the host transaction" do
    connection = ActiveRecord::Base.connection
    connection.transaction(isolation: :read_committed) do
      expect { described_class.read(connection) { raise "Analysis must not execute" } }.to raise_error(ArgumentError, /existing transaction is read committed/)
      expect(connection.select_value("SHOW transaction_isolation")).to eq("read committed")
    end
  end

  it "refuses unsupported adapters even when a transaction is open" do
    connection = double("connection", adapter_name: "SQLite")
    expect(connection).not_to receive(:transaction_open?)
    expect { described_class.read(connection) {} }.to raise_error(ArgumentError, /host analysis provider/)
  end
end
