# frozen_string_literal: true

# Synthetic host business adapter. No business terms or tables are registered in
# the gem. This demo has no tenant model, so the reporting capability is admin-only.
class DemoPurchaseAnalysis
  def self.tools(user)
    return [] unless user&.admin?

    [WulinAgent::ToolSpec.new(
      scope_parameters: %w[date_from date_to],
      name: "analyze_commentary_purchases", controller: :host, operation: "analyze", mutating: false,
      description: "Analyze customers buying commentary positions. Automatically shows a chart/table. " \
        "Counts only confirmed commentary purchases (excludes drafts, cancellations, refunds and advertising). " \
        "Default metric: purchased quantity, not order count. Default period: ALL available dates, never assume a month. " \
        "Use task composition for percentage shares, including Top N with shares; ranking for ranks or magnitudes alone. " \
        "Use task time_series for quantity or revenue by day/month. Only observed buckets are returned; missing periods are not zero. " \
        "Dates use a date-only Gregorian calendar. For an explicit period, pass inclusive ISO dates.",
      params_schema: {properties: WulinAgent::AnalysisTools::PRESENTATION.merge(
        metric: {type: "string", enum: %w[quantity revenue], description: "quantity (default), or revenue in CNY."},
        task: {type: "string", enum: %w[ranking comparison composition time_series], description: "ranking (default), comparison, composition for shares, or time_series by booking date."},
        time_bucket: {type: "string", enum: %w[day month], description: "For time_series only: day (default) or month; no gap filling."},
        date_from: {type: "string", description: "Optional inclusive YYYY-MM-DD; omit for all dates."},
        date_to: {type: "string", description: "Optional inclusive YYYY-MM-DD; omit for all dates."},
        limit: {type: "integer", description: "Customers to show (1–20, default 5)."},
        order: {type: "string", enum: WulinAgent::AnalysisResult::ORDERS, description: "For ranking only: highest (default) or lowest first, for smallest/bottom N."}
      )},
      callable: ->(params, actor) { call(params, actor) }
    )]
  end

  def self.call(params, user)
    return {"error" => "This demo report requires an administrator"} unless user&.admin?
    %w[demo_bookings demo_customers demo_commentary_positions].each do |controller|
      WulinAgent::GridAccess.authorize!(user, WulinAgent::GridAccess.find_grid!(controller), "index")
    end
    metric = params.fetch("metric", "quantity")
    return {"error" => "Unknown purchase metric"} unless %w[quantity revenue].include?(metric)
    task = params.fetch("task", "ranking")
    return {"error" => "Unsupported report task"} unless %w[ranking comparison composition time_series].include?(task)
    return {"error" => "time_bucket must be day or month"} unless %w[day month].include?(params.fetch("time_bucket", "day"))
    from = WulinAgent::TemporalScope.date(params["date_from"]) if params["date_from"].present?
    to = WulinAgent::TemporalScope.date(params["date_to"]) if params["date_to"].present?
    return {"error" => "date_from must not be after date_to"} if from && to && from > to

    query = DemoBooking.joins(:demo_commentary_position)
      .where(status: "confirmed", demo_commentary_positions: {product_type: "commentary"})
    query = query.where(booked_on: from..to) if from || to
    WulinAgent::AnalysisSnapshot.read(DemoBooking.connection) { result(query, metric, task, params, from, to) }
  rescue ArgumentError, TypeError, WulinAgent::GridAccess::Error => e
    {"error" => e.message}
  end

  def self.result(query, metric, task, params, from, to)
    return {"error" => "This report cannot combine different currencies"} if metric == "revenue" && (query.distinct.pluck(:currency) - ["CNY"]).any?
    temporal = task == "time_series"
    grain = params.fetch("time_bucket", "day")
    grouped = query.group(temporal ? :booked_on : :demo_customer_id)
    # Calculate money in integer cents; only convert for the report's CNY unit.
    totals = (metric == "quantity") ? grouped.sum(:quantity) : grouped.sum("CAST(quantity AS numeric) * unit_price_cents")
    if temporal
      totals = totals.each_with_object(Hash.new(0)) do |(date, amount), buckets|
        buckets[WulinAgent::TemporalScope.bucket(date, grain: grain, timezone: "date_only")] += amount
      end
    end
    customers = temporal ? {} : DemoCustomer.where(id: totals.keys).index_by(&:id)
    rows = totals.map do |id, amount|
      customer = customers[id]
      {id: temporal ? id : customer.code, label: temporal ? id : "#{customer.name} (#{customer.code})",
       value: (metric == "quantity") ? amount : BigDecimal(amount.to_s) / 100}
    end
    period = (from || to) ? "#{from || "start"} to #{to || "latest"}" : "all available dates"
    WulinAgent::AnalysisResult.build(
      title: "#{temporal ? "Over time" : "Customers"} — #{(metric == "quantity") ? "commentary purchased quantity" : "commentary revenue (CNY)"}",
      rows: rows, dimension: temporal ? {name: "booked_on", label: "Booking #{grain}", type: "temporal"} : {name: "customer", label: "Customer", type: "nominal"},
      measure: {name: metric, label: (metric == "quantity") ? "Purchased quantity" : "Revenue (CNY)",
                unit: (metric == "quantity") ? "positions" : "CNY", precision: (metric == "quantity") ? 0 : 2, additive: true, partitioned: true},
      scope: {source: "demo_bookings", source_label: "Demo purchases", coverage: "complete", matched_records: query.count,
              temporal: temporal ? WulinAgent::TemporalScope.build(grain: grain, timezone: "date_only", from: from, to: to) : nil,
              summary: "Confirmed · #{period} · #{(metric == "quantity") ? "Quantity (positions)" : "Revenue (CNY)"}",
              as_of: Time.current.iso8601,
              filters: {status: "confirmed", product_type: "commentary", date_from: from&.iso8601, date_to: to&.iso8601}.compact,
              description: "Confirmed commentary purchases; #{period}. Metric: #{metric}. Cancellations, refunds, drafts and advertising excluded."},
      task: task, presentation: params.fetch("presentation", "auto"), limit: params.fetch("limit", 5),
      order: params.fetch("order", "highest")
    )
  end
end
