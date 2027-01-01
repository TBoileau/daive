import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  ActivityHeatmap,
  BarChart,
  ChartLegend,
  DonutChart,
  LineChart,
  SeriesKey,
  Sparkline,
} from "../../src/index.ts"
import { DAY, NOW } from "../support/args.ts"
import {
  ERRORS_PER_HOUR,
  ISSUES_BY_LABEL,
  MRS_BY_PROJECT,
  MRS_PER_WEEK,
  PIPELINE_MINUTES,
  PIPELINES_PER_DAY,
} from "../support/samples.ts"

const day = (at: number) =>
  new Date(at).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" })

const WEEKS = {
  points: MRS_PER_WEEK.opened.map((opened, index) => ({
    x: day(MRS_PER_WEEK.start + index * 7 * DAY),
    values: [opened, MRS_PER_WEEK.merged[index] ?? null],
  })),
  series: [
    { key: "opened", label: "Opened" },
    { key: "merged", label: "Merged" },
  ],
}
const HOURS = {
  points: ERRORS_PER_HOUR.server.map((server, index) => ({
    x: `${index}:00`,
    values: [server, ERRORS_PER_HOUR.browser[index] ?? null],
  })),
  series: [
    { key: "server", label: "Server" },
    { key: "browser", label: "Browser" },
  ],
}
const DAYS = {
  points: PIPELINES_PER_DAY.passed.map((passed, index) => ({
    x: day(PIPELINES_PER_DAY.start + index * DAY),
    values: [
      passed,
      PIPELINES_PER_DAY.failed[index] ?? null,
      PIPELINES_PER_DAY.canceled[index] ?? null,
    ],
  })),
  series: [
    { key: "passed", label: "Passed" },
    { key: "failed", label: "Failed" },
    { key: "canceled", label: "Canceled" },
  ],
}

const meta = preview.meta({
  title: "Charts/Charts",
  component: LineChart,
  subcomponents: { BarChart, DonutChart, ChartLegend, Sparkline, ActivityHeatmap },
  args: { ...WEEKS, ariaLabel: "Merge requests per week", height: 240 },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
})

/** Read point by point from the keyboard, or with a screen reader. */
export const Lines = meta.story({})

Lines.test("gives its values from the keyboard", async ({ canvas, userEvent }) => {
  const points = canvas.getAllByRole("button", { name: /Opened: \d+/ })
  await expect(points).toHaveLength(12)
  await userEvent.tab()
  await expect(points[0]).toHaveFocus()
  await userEvent.keyboard("{ArrowRight}")
  await expect(points[1]).toHaveFocus()
  await expect(points[1]).toHaveAccessibleName(/Opened: 9 and Merged: 10/)
})

/** A hole in the data is a hole in the line. */
export const Area = meta.story({
  args: { ...HOURS, ariaLabel: "Errors per hour", area: true },
})
/** As many colors as the theme holds; each line is also named at its end. */
export const ManyLines = meta.story({
  args: {
    points: Array.from({ length: 8 }, (_, index) => ({
      x: day(MRS_PER_WEEK.start + (index + 4) * 7 * DAY),
      values: PIPELINE_MINUTES.map(([, minutes]) => minutes[index] ?? null),
    })),
    series: PIPELINE_MINUTES.map(([project]) => ({ key: project, label: project })),
    ariaLabel: "Minutes per pipeline",
    formatValue: (minutes) => `${minutes} min`,
  },
})
export const NoData = meta.story({ args: { points: [], series: [] } })
export const Bars = meta.story({
  render: () => <BarChart {...WEEKS} ariaLabel="Merge requests per week" height={240} />,
})
export const StackedBars = meta.story({
  render: () => <BarChart {...DAYS} ariaLabel="Pipelines per day" stacked height={240} />,
})
export const HorizontalBars = meta.story({
  render: () => (
    <BarChart
      points={ISSUES_BY_LABEL.map(([label, count]) => ({ x: label, values: [count] }))}
      series={[{ key: "issues", label: "Issues" }]}
      ariaLabel="Issues by label"
      horizontal
      height={220}
    />
  ),
})
/** One series' mark, beside a word of one's own. */
export const KeyAlone = meta.story({
  render: () => (
    <p className="flex items-center gap-2 text-body">
      <SeriesKey index={0} /> Opened
      <SeriesKey index={1} mark="line" /> Merged
    </p>
  ),
})
export const Donut = meta.story({
  render: () => (
    <DonutChart
      slices={MRS_BY_PROJECT.map(([label, value]) => ({ label, value }))}
      ariaLabel="Merge requests by project"
    />
  ),
})
export const DonutManySlices = meta.story({
  render: () => (
    <DonutChart
      slices={ISSUES_BY_LABEL.map(([label, value]) => ({ label, value }))}
      ariaLabel="Issues by label"
    />
  ),
})
export const LegendAlone = meta.story({
  render: () => (
    <ChartLegend
      items={[
        { key: "opened", label: "Opened", value: "42" },
        { key: "merged", label: "Merged", value: "38", note: "90 %" },
      ]}
    />
  ),
})
/** A trend at the size of a word. */
export const Sparklines = meta.story({
  tags: ["new"],
  render: () => (
    <div className="flex items-center gap-6">
      <Sparkline values={[3, 5, 4, 8, 6, 9, 12]} label="Up" tone="success" />
      <Sparkline values={[12, 9, 10, 6, 7, 4, 3]} label="Down" tone="danger" />
      <Sparkline values={[4, 4, 5, 4, 4, 5, 4]} label="Steady" tone="neutral" />
      <Sparkline values={[2, 6, 3, 8, 5, 9, 7]} label="Lively" />
    </div>
  ),
})
/** A year at a glance, a square per day. */
export const Heatmap = meta.story({
  tags: ["new"],
  render: () => (
    <ActivityHeatmap
      aria-label="Conversations per day"
      days={Array.from({ length: 182 }, (_, index) => ({
        day: new Date(NOW - (181 - index) * DAY).toISOString().slice(0, 10),
        count: index % 7 > 4 ? 0 : (index * 7) % 11,
      }))}
    />
  ),
})

Heatmap.test("keeps the keys' place while the pointer moves", async ({ canvas, userEvent }) => {
  const days = canvas.getAllByRole("button")
  const [at, next, far] = [days[10], days[17], days[40]]
  if (at === undefined || next === undefined || far === undefined) throw new Error("no day")
  await userEvent.click(at)
  await userEvent.hover(far)
  await userEvent.keyboard("{ArrowRight}")
  await expect(next).toHaveFocus()
})
