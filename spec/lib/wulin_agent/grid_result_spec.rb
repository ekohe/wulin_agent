# frozen_string_literal: true

require "rails_helper"
require "wulin_agent/grid_result"

RSpec.describe WulinAgent::GridResult do
  before do
    WulinAgent::Catalog.reset!
    load_dummy_grids
  end

  describe ".grid_result?" do
    it "is true for Wulin index JSON" do
      expect(described_class.grid_result?("rows" => [], "total" => 0)).to be(true)
    end

    it "is false for errors and non-grid payloads" do
      expect(described_class.grid_result?("error" => "unauthorized")).to be(false)
      expect(described_class.grid_result?(nil)).to be(false)
      expect(described_class.grid_result?([])).to be(false)
    end
  end

  describe ".wrap" do
    it "uses full grid columns including ID when given a catalog descriptor" do
      grid = WulinAgent::Catalog.find("people")
      columns = described_class.wrap(grid, {"total" => 0, "rows" => []})["columns"]
      expect(columns.first["name"]).to eq("id")
    end
    it "adds display and columns for grid payloads" do
      payload = {"total" => 1, "offset" => 0, "rows" => [["Alice", "Martin"]]}

      result = described_class.wrap(PersonGrid, payload)

      expect(result["display"]).to eq("grid")
      expect(result["total"]).to eq(1)
      expect(result["columns"]).to include(
        hash_including("name" => "first_name", "label" => "First name"),
        hash_including("name" => "last_name")
      )
    end

    it "returns the payload unchanged when it is not a grid result" do
      payload = {"error" => "unauthorized"}

      expect(described_class.wrap(PersonGrid, payload)).to eq(payload)
    end

    it "aligns column headers with the grid column order" do
      payload = {"total" => 0, "rows" => []}

      result = described_class.wrap(PersonGrid, payload)
      names = result["columns"].map { |c| c["name"] }

      expect(names).to eq(PersonGrid.columns.map { |c| c.name.to_s })
    end

    it "keeps columns already set by list projection" do
      payload = {
        "total" => 0,
        "rows" => [],
        "columns" => [{"name" => "first_name", "label" => "First name"}]
      }

      result = described_class.wrap(PersonGrid, payload)

      expect(result["columns"]).to eq(payload["columns"])
    end
  end

  describe ".object_rows" do
    it "normalizes declared array rows and refuses ambiguous mappings" do
      payload = {"columns" => [{"name" => "id"}, {"name" => "name"}], "rows" => [[1, "Atlas"]]}
      expect(described_class.object_rows(PersonGrid, payload)).to eq([{"id" => 1, "name" => "Atlas"}])
      expect { described_class.object_rows(PersonGrid, payload.merge("rows" => [[1]])) }.to raise_error(ArgumentError, /match/)
    end
  end
end
