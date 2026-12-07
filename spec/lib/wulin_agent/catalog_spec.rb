# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::Catalog do
  before do
    described_class.reset!
    load_dummy_grids
  end

  describe ".all" do
    it "rebuilds the registry when Grid.grids was cleared after load" do
      WulinMaster::Grid.grids.clear

      expect(described_class.all.map(&:controller)).to include("people")
    end
  end

  describe ".find" do
    it "describes people grid columns, actions, and choices" do
      grid = described_class.find("people")

      expect(grid.controller).to eq("people")
      expect(grid.controller_class).to eq(PeopleController)
      expect(grid.screen_name).to eq("person")
      expect(grid.grid_class).to eq(PersonGrid)

      first_name = grid.columns.find { |c| c.name == :first_name }
      expect(first_name.label).to eq("First name")
      expect(first_name.sql_type).to eq(:string)
      expect(first_name.full_name).to eq("first_name")

      job = grid.columns.find { |c| c.name == :job }
      expect(job.choices).to eq(PersonGrid::JOBS)

      status = grid.columns.find { |c| c.name == :status }
      expect(status.sql_type).to eq(:enum)
      expect(status.choices).to eq(Person.statuses.keys)

      expect(grid.default_actions).to eq(
        "create" => true,
        "edit" => true,
        "delete" => true
      )

      expect(grid.custom_actions.map { |a| a[:name] }).to include(:fullscreen)
    end

    it "keys each grid by its path segment when several grids share a model" do
      writable = nil
      read_only = nil
      WulinMaster::Grid.grids.delete(PersonGrid)

      writable = Class.new(WulinMaster::Grid) do
        def self.name = "WritablePersonGrid"

        model Person
        path "/admin/people"
        column :first_name

        load_default_actions
      end
      read_only = Class.new(WulinMaster::Grid) do
        def self.name = "ArchivePersonGrid"

        model Person
        path "/admin/people_archive"
        column :first_name
      end

      WulinMaster::Grid.grids << writable unless WulinMaster::Grid.grids.include?(writable)
      WulinMaster::Grid.grids << read_only unless WulinMaster::Grid.grids.include?(read_only)
      described_class.reset!

      expect(described_class.all.map(&:controller)).to include("people", "people_archive")

      primary = described_class.find("people")
      expect(primary.grid_class).to eq(writable)
      expect(primary.default_actions["create"]).to be(true)

      archive = described_class.find("people_archive")
      expect(archive.grid_class).to eq(read_only)
      expect(archive.default_actions["create"]).to be(false)
    ensure
      WulinMaster::Grid.grids.delete(writable) if writable
      WulinMaster::Grid.grids.delete(read_only) if read_only
      WulinMaster::Grid.grids << PersonGrid unless WulinMaster::Grid.grids.include?(PersonGrid)
      described_class.reset!
    end
  end
end
