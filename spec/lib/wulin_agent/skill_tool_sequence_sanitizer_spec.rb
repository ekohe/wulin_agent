# frozen_string_literal: true

require "spec_helper"
require "wulin_agent/skill_tool_sequence_sanitizer"

RSpec.describe WulinAgent::SkillToolSequenceSanitizer do
  describe ".sanitize_sequence" do
    it "does not distill the retired numeric-submission tool into new skills" do
      expect(described_class.sanitize_sequence([{"tool" => "render_chart", "params" => {"data" => []}}])).to eq([])
    end
    it "strips bulky plan payloads from host provisioning tools" do
      steps = [
        {
          "tool" => "analyze_config_flow",
          "params" => {"plan" => {"theme_id" => 39, "prompts" => [{"prompt" => "x" * 500}]}}
        },
        {
          "tool" => "provision_prompt_config",
          "params" => {"plan" => {"labels" => []}, "dry_run" => true}
        },
        {
          "tool" => "provision_prompt_config",
          "params" => {"plan" => {"labels" => []}, "dry_run" => false}
        }
      ]

      expect(described_class.sanitize_sequence(steps)).to eq(
        [
          {"tool" => "analyze_config_flow", "params" => {}},
          {"tool" => "provision_prompt_config", "params" => {"dry_run" => true}},
          {"tool" => "provision_prompt_config", "params" => {"dry_run" => false}}
        ]
      )
    end

    it "keeps grid structure but drops domain-specific filter values" do
      steps = [
        {
          "tool" => "list_records",
          "params" => {
            "controller" => "themes",
            "count" => 50,
            "sort_col" => "name",
            "sort_dir" => "ASC",
            "filters" => [{"column" => "name", "operator" => "include", "value" => "Semiconductor"}]
          }
        }
      ]

      expect(described_class.sanitize_sequence(steps)).to eq(
        [
          {
            "tool" => "list_records",
            "params" => {
              "controller" => "themes",
              "count" => 50,
              "sort_col" => "name",
              "sort_dir" => "ASC",
              "filters" => [{"column" => "name", "operator" => "include"}]
            }
          }
        ]
      )
    end

    it "keeps list projection params and drops the debug flag" do
      steps = [
        {
          "tool" => "list_records",
          "params" => {
            "controller" => "articles",
            "row_format" => "objects",
            "text_max_chars" => 500,
            "debug" => true
          }
        }
      ]

      expect(described_class.sanitize_sequence(steps)).to eq(
        [
          {
            "tool" => "list_records",
            "params" => {
              "controller" => "articles",
              "row_format" => "objects",
              "text_max_chars" => 500
            }
          }
        ]
      )
    end

    it "removes consecutive duplicate sanitized steps" do
      steps = [
        {"tool" => "analyze_config_flow", "params" => {"plan" => {"theme_id" => 1}}},
        {"tool" => "analyze_config_flow", "params" => {"plan" => {"theme_id" => 2}}}
      ]

      expect(described_class.sanitize_sequence(steps)).to eq(
        [{"tool" => "analyze_config_flow", "params" => {}}]
      )
    end

    it "keeps analytical structure without freezing a chart preference or period" do
      steps = [{"tool" => "analyze_grid", "params" => {
        "controller" => "people", "group_by" => "job", "task" => "comparison",
        "presentation" => "line", "date_from" => "2026-10-01", "data" => [{"value" => 1}]
      }}]
      expect(described_class.sanitize_sequence(steps)).to eq([
        {"tool" => "analyze_grid", "params" => {"controller" => "people", "group_by" => "job", "task" => "comparison"}}
      ])
    end
  end
end
