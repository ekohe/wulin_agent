# frozen_string_literal: true

module WulinAgent
  class AnalysisTools
    PRESENTATION = {
      presentation: {type: "string", enum: AnalysisResult::VIEWS,
                     description: "Default auto. Set a different view only when the CURRENT USER explicitly requests it; skill examples are not user preferences. Honor table/text-only requests. Incompatible views get an explained alternative."}
    }.freeze

    def self.build
      [ToolSpec.new(
        scope_parameters: %w[filters],
        name: "analyze_grid", controller: nil, operation: "index", mutating: false,
        description: "Count records by a visible grid column, rank categories or show a time trend. " \
          "Computes all matching rows deterministically (up to 5000), returning trusted data and primary-view guidance. " \
          "Use instead of manually counting list_records. " \
          "For business measures, sums, or joins, prefer an available host analysis tool.",
        params_schema: {properties: PRESENTATION.merge(
          controller: {type: "string", description: "Controller from list_grids."},
          group_by: {type: "string", description: "Visible column from get_columns."},
          task: {type: "string", enum: AnalysisResult::TASKS, description: "comparison (default), ranking, time_series, or composition."},
          time_bucket: {type: "string", enum: %w[day month], description: "For time_series only. Default day. Dates retain their calendar date; timestamps require UTC offsets and use the host timezone. Only observed buckets; no gap filling."},
          filters: {type: "array", items: MetaGridTools::FILTER_ITEM, description: "Same authorized filters as list_records; date ranges are not supported here."},
          limit: {type: "integer", description: "Categories to show (1–20, default 10). Time series are never silently truncated."},
          order: {type: "string", enum: AnalysisResult::ORDERS, description: "For ranking only: highest (default) or lowest first, for smallest/bottom N."}
        ), required: %w[controller group_by]},
        callable: ->(params, user) { GridAnalysis.call(params, user) }
      )]
    end
  end
end
