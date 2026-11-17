import {memo, useCallback, useState} from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  Label,
  LabelList,
} from "recharts";
import {CHART_SLOTS, pieSlices, pivotSeries} from "../chartResult.js";
import {strings} from "../strings.js";
import {formatNumber, formatShare} from "../presentationFormat.js";

function formatValue(value) {
  return value == null || value === "" ? "—" : String(value);
}

// Every value the chart was given, for readers who cannot see or hover it.
function ChartTable({columns, rows}) {
  return (
    <details className="wulin-agent-chart__data">
      <summary>{strings.chartData}</summary>
      <div className="wulin-agent-grid-result__scroll">
        <table className="wulin-agent-grid-result__table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key} scope="col">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {columns.map((column) => (
                  <td key={column.key}>{formatValue(row[column.key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function axisProps(theme, label, vertical) {
  return {
    // Room at both ends so a line's first and last markers are not clipped.
    ...(vertical ? {} : {padding: {left: 12, right: 12}}),
    tick: {fill: theme.text},
    tickLine: false,
    axisLine: false,
    label: label
      ? vertical
        ? {value: label, angle: -90, position: "insideLeft", fill: theme.text}
        : {
            value: label,
            position: "insideBottom",
            offset: -10,
            fill: theme.text,
          }
      : undefined,
  };
}

function pieChart(slices, denominator, donut, theme, animate, tooltipStyle) {
  return (
    <PieChart>
      <Tooltip
        contentStyle={tooltipStyle}
        formatter={(value, name, item) => [
          `${value.toLocaleString()} (${(item.payload.share * 100).toFixed(1)}%)`,
          name,
        ]}
      />
      <Pie
        data={slices}
        dataKey="value"
        nameKey="label"
        innerRadius={donut ? "55%" : 0}
        outerRadius="85%"
        stroke={theme.bg}
        strokeWidth={2}
        isAnimationActive={animate}
      >
        {slices.map((slice, i) => (
          <Cell
            key={slice.key || i}
            fill={slice.kind === "remainder" ? theme.text : theme.series[i]}
          />
        ))}
        {donut && (
          <Label
            className="wulin-agent-chart__total"
            value={denominator.toLocaleString()}
            position="center"
            fill={theme.text}
          />
        )}
      </Pie>
    </PieChart>
  );
}

function seriesChart(
  type,
  rows,
  series,
  {x, y, orientation, timeAxis, precision, labelWidth},
  theme,
  animate,
  tooltipStyle,
) {
  const legend = series.length > 1 && (
    <Legend verticalAlign="top" height={28} />
  );
  const grid = (
    <CartesianGrid
      vertical={orientation === "horizontal"}
      horizontal={orientation !== "horizontal"}
      stroke={theme.grid}
      strokeDasharray="3 5"
      strokeOpacity={0.6}
    />
  );
  const axes = (
    <>
      <XAxis
        dataKey={timeAxis ? "time" : "label"}
        {...axisProps(theme, x, false)}
        {...(timeAxis
          ? {
              type: "number",
              scale: "time",
              domain: ["dataMin", "dataMax"],
              tickFormatter: (value) =>
                new Date(value).toISOString().slice(0, 10),
            }
          : {})}
      />
      <YAxis {...axisProps(theme, y, true)} allowDecimals={precision !== 0} />
    </>
  );

  if (type === "line") {
    return (
      <LineChart data={rows} margin={{bottom: 20, left: 10, right: 32}}>
        {grid}
        {axes}
        <Tooltip
          contentStyle={tooltipStyle}
          {...(timeAxis
            ? {
                labelFormatter: (value) =>
                  new Date(value).toISOString().slice(0, 10),
              }
            : {})}
        />
        {legend}
        {series.map((name, i) => (
          <Line
            key={name}
            type="linear"
            dataKey={name}
            stroke={theme.series[i]}
            strokeWidth={2}
            dot={{
              r: 3,
              fill: theme.series[i],
              stroke: theme.bg,
              strokeWidth: 2,
            }}
            isAnimationActive={animate}
          />
        ))}
      </LineChart>
    );
  }

  return (
    <BarChart
      data={rows}
      layout={orientation === "horizontal" ? "vertical" : "horizontal"}
      margin={{bottom: 20, left: 0, right: 60}}
    >
      {grid}
      {orientation === "horizontal" ? (
        <>
          <XAxis
            type="number"
            {...axisProps(theme, y, false)}
            allowDecimals={precision !== 0}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={labelWidth}
            tick={{fill: theme.text}}
            tickLine={false}
            axisLine={false}
          />
        </>
      ) : (
        axes
      )}
      <Tooltip
        contentStyle={tooltipStyle}
        cursor={{fill: theme.grid, opacity: 0.4}}
      />
      {legend}
      {series.map((name, i) => (
        <Bar
          key={name}
          dataKey={name}
          fill={theme.series[i]}
          maxBarSize={24}
          radius={orientation === "horizontal" ? [0, 4, 4, 0] : [4, 4, 0, 0]}
          isAnimationActive={animate}
        >
          {orientation === "horizontal" && series.length === 1 && (
            <LabelList
              dataKey={name}
              position="right"
              fill={theme.text}
                            formatter={(value) => formatNumber(value, {precision})}
            />
          )}
        </Bar>
      ))}
    </BarChart>
  );
}

export const ChartResult = memo(function ChartResult({result, embedded = false, showData = true}) {
  const [width, setWidth] = useState(0);
  const onResize = useCallback((next) => setWidth(next), []);
  const {type, title, data, x, y} = result;
  if (!data?.length) {
    return <p className="wulin-agent-chart__empty">{strings.chartEmpty}</p>;
  }

  const theme = {
    series: Array.from({length: CHART_SLOTS}, (_, i) => `var(--wulin-agent-chart-${i + 1})`),
    text: "var(--wulin-agent-text-muted)", grid: "var(--wulin-agent-border)", bg: "var(--wulin-agent-bg)",
  };
  const animate = false;
  const tooltipStyle = {
    background: theme.bg,
    border: `1px solid ${theme.grid}`,
    borderRadius: "8px",
    fontSize: "var(--wulin-agent-chart-label-size)",
    boxShadow: "0 4px 16px rgb(0 0 0 / 0.08)",
    color: theme.text,
  };
  const labelColumn = {key: "label", label: x || strings.chartLabel};

  let chart,
    table,
    parts,
    hiddenSeries = 0;
  const arc = type === "pie" || type === "donut";
  const remainderGroups = result.composition?.parts.find((p) => p.kind === "remainder")?.group_count;
  if (arc) {
    const denominator =
      result.composition?.denominator ??
      data.reduce((sum, point) => sum + point.value, 0);
    // Legacy pie messages retain their saved folding behavior. New charts carry
    // exact parts; canonical analyses already include an explicit remainder.
    const slices =
      result.composition || result.exact_parts || type === "donut"
        ? data
        : pieSlices(data, strings.chartOther);
    parts = slices.map((p) => ({
      ...p,
      share: p.share ?? p.value / denominator,
    }));
    chart = pieChart(
      parts,
      denominator,
      type === "donut",
      theme,
      animate,
      tooltipStyle,
    );
    table = {
      columns: [
        labelColumn,
        {key: "value", label: y || strings.chartValue},
        {key: "percentage", label: strings.chartShare},
      ],
      rows: (result.composition || result.exact_parts || type === "donut"
        ? parts
        : data.map((p) => ({...p, share: p.value / denominator}))
      ).map((p) => ({...p, percentage: `${(p.share * 100).toFixed(1)}%`})),
    };
  } else {
    const pivot = pivotSeries(data);
    chart = seriesChart(
      type,
      pivot.rows,
      pivot.series,
      {
        x,
        y,
        orientation: result.orientation,
        timeAxis: result.time_axis,
        precision: result.value_precision,
        labelWidth: Math.max(92, Math.min(145, width * 0.3)),
      },
      theme,
      animate,
      tooltipStyle,
    );
    hiddenSeries = pivot.hiddenSeries;
    table = {
      columns: [
        labelColumn,
        ...pivot.allSeries.map((name) => ({
          key: name,
          label: name === "value" ? y || strings.chartValue : name,
        })),
      ],
      rows: pivot.rows,
    };
  }

  return (
    <div className={`wulin-agent-chart${embedded ? " is-embedded" : ""}`}>
      {!embedded && title && (
        <p className="wulin-agent-chart__title">{title}</p>
      )}
      {!embedded && (
        <p className="wulin-agent-chart__note">
          {result.data_scope || strings.chartScopeUnknown}
        </p>
      )}
      <div className={arc ? "wulin-agent-chart__composition" : undefined}>
        <div className="wulin-agent-chart__plot">
          <ResponsiveContainer
            width="100%"
            minWidth={0}
            onResize={onResize}
            height={
              arc ? 240 : result.orientation === "horizontal"
                ? Math.max(220, data.length * 38 + 50)
                : 280
            }
          >
            {chart}
          </ResponsiveContainer>
        </div>
        {arc && (
          <ul className="wulin-agent-chart__legend" aria-label="Chart legend">
            {parts.map((part, i) => (
              <li key={part.key || i}>
                <span
                  className="wulin-agent-chart__swatch"
                  style={{
                    backgroundColor:
                      part.kind === "remainder" ? theme.text : theme.series[i],
                  }}
                />
                <span className="wulin-agent-chart__legend-label">{part.label}{part.kind === "remainder" && Number.isInteger(remainderGroups) && <small>{strings.analysisGroups(remainderGroups)}</small>}</span>
                <strong>
                  {formatNumber(part.value, {
                    precision: result.value_precision,
        labelWidth: Math.max(92, Math.min(145, width * 0.3)),
                  })}
                </strong>
                <span>{formatShare(part.share)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {arc && !embedded && (
        <p className="wulin-agent-chart__note">
          {result.composition
            ? strings.chartWholeScope
            : strings.chartProvidedScope}
        </p>
      )}
      {!embedded && result.composition?.parts
        .filter((p) => p.kind === "remainder")
        .map((p) => (
          <p className="wulin-agent-chart__note" key={p.id}>
            {strings.chartRemainder(p.value, p.group_count)}
          </p>
        ))}
      {hiddenSeries > 0 && (
        <p className="wulin-agent-chart__note">
          {strings.chartSeriesHidden(hiddenSeries)}
        </p>
      )}
      {showData && <ChartTable columns={table.columns} rows={table.rows} />}
    </div>
  );
});
