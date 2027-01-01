import {
  Check,
  CircleDashed,
  ExternalLink,
  ImageOff,
  LoaderCircle,
  Minus,
  Plus,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react"
import type { ReactNode } from "react"
import { BarChart } from "../charts/BarChart.tsx"
import { LineChart } from "../charts/LineChart.tsx"
import { Sparkline } from "../charts/Sparkline.tsx"
import { Markdown } from "../content/Markdown.tsx"
import { isExternal } from "../content/markdownRules.ts"
import { List, Row } from "../data/List.tsx"
import { Table } from "../data/Table.tsx"
import { Timeline } from "../data/Timeline.tsx"
import { cx, focusRing } from "../internal/cx.ts"
import { useFormatters, useT } from "../internal/i18n.tsx"
import { useNow } from "../internal/useNow.ts"
import { ComponentsMessages } from "../messages.ts"
import { Badge } from "../primitives/Badge.tsx"
import { Button } from "../primitives/Button.tsx"
import { TONE_TEXT } from "../primitives/tones.ts"
import type { LucideIcon, Tone } from "../types.ts"
import {
  type GenericChoice,
  type GenericContent,
  type GenericFigure,
  type GenericItem,
  type GenericLink,
  type GenericStep,
  isOwnImage,
  linkOf,
  ownPage,
  trendOf,
} from "./generic.ts"

export interface GenericProps {
  readonly content: GenericContent
  /** What it shows, for who does not see it: usually the title of its frame. */
  readonly label: string
  /** I pick one of what is compared, by its rank. */
  readonly onChoose?: ((index: number) => void) | undefined
}

/**
 * Draws plain data, whatever gave it: a list, a table, a figure and how it went, a chart, steps, a
 * text, links, an image, a deadline, two or three choices side by side. In a `TemplateFrame`, a
 * list takes `padding="none"`.
 */
export const Generic = ({ content, label, onChoose }: GenericProps) => {
  switch (content.type) {
    case "list":
      return <ItemList items={content.items} label={label} />
    case "table":
      return (
        <Table
          label={label}
          columns={content.columns.map((name, at) => ({ key: String(at), label: name }))}
          rows={content.rows.map((row) =>
            Object.fromEntries(row.map((cell, at) => [String(at), <Cell key="" value={cell} />])),
          )}
        />
      )
    case "number":
      return <Figure figure={content} label={label} />
    case "chart": {
      const Chart = content.kind === "bar" ? BarChart : LineChart
      return (
        <Chart
          ariaLabel={label}
          height={220}
          series={content.series.map(({ name }, at) => ({ key: String(at), label: name }))}
          points={content.categories.map((x, at) => ({
            x,
            values: content.series.map(({ values }) => values[at] ?? null),
          }))}
        />
      )
    }
    case "steps":
      return <StepList steps={content.steps} label={label} />
    case "text":
      return <Markdown source={content.text} resolveLink={ownPage} />
    case "links":
      return <LinkList links={content.links} label={label} />
    case "image":
      return <Picture src={content.src} alt={content.alt} />
    case "deadline":
      return <Deadline at={content.at} label={content.label} />
    case "comparison":
      return <Comparison choices={content.choices} label={label} onChoose={onChoose} />
  }
}

const Cell = ({ value }: { readonly value: string | number | null }) => {
  const f = useFormatters()
  return typeof value === "number" ? (
    <span className="tabular-nums">{f.number(value)}</span>
  ) : (
    (value ?? "")
  )
}

const ranked = <A,>(all: ReadonlyArray<A>) => all.map((one, at) => ({ one, key: String(at) }))

const ItemList = ({
  items,
  label,
}: {
  readonly items: ReadonlyArray<GenericItem>
  readonly label: string
}) => (
  <List
    aria-label={label}
    variant="plain"
    items={ranked(items)}
    getKey={({ key }) => key}
    renderRow={({ one: { title, detail, state, tone = "neutral", href } }) => {
      const to = href === undefined ? null : linkOf(href)
      return (
        <Row
          title={title}
          titleHint={title}
          meta={detail}
          href={to ?? undefined}
          chevron={to === null ? false : isExternal(to) ? "external" : "page"}
          trailing={state === undefined ? undefined : <Badge tone={tone}>{state}</Badge>}
        />
      )
    }}
  />
)

const WAYS = { up: TrendingUp, down: TrendingDown, flat: Minus } as const

const Figure = ({ figure, label }: { readonly figure: GenericFigure; readonly label: string }) => {
  const t = useT(ComponentsMessages)
  const f = useFormatters()
  const { value, unit, label: under, history = [] } = figure
  const trend = trendOf(figure)
  const Way = trend === null ? null : WAYS[trend.way]
  const by = trend === null ? "" : f.number(trend.by, { signDisplay: "exceptZero" })
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <p className="text-[30px] leading-9 font-semibold tracking-tight text-primary tabular-nums">
          {f.number(value)}
          {unit === undefined ? null : (
            <span className="ml-1.5 text-body font-normal tracking-normal text-secondary">
              {unit}
            </span>
          )}
        </p>
        {under === undefined ? null : <p className="mt-1 text-small text-secondary">{under}</p>}
        {trend === null || Way === null ? null : (
          <p className={cx("mt-1 flex items-center gap-1 text-small", TONE_TEXT[trend.tone])}>
            <Way aria-hidden className="size-3.5 shrink-0" />
            {t("figureTrend", { by })}
          </p>
        )}
      </div>
      {history.length < 2 ? null : (
        <Sparkline
          values={history}
          label={t("figureHistory", {
            name: label,
            from: f.number(history[0] ?? 0),
            to: f.number(history.at(-1) ?? 0),
          })}
          tone={trend === null || trend.tone === "neutral" ? "accent" : trend.tone}
          className="h-10 w-32"
        />
      )}
    </div>
  )
}

const STEPS = {
  waiting: { icon: CircleDashed, tone: "neutral", word: "stepWaiting" },
  working: { icon: LoaderCircle, tone: "working", word: "stepWorking" },
  done: { icon: Check, tone: "success", word: "stepDone" },
  failed: { icon: X, tone: "danger", word: "stepFailed" },
} as const satisfies Record<
  GenericStep["state"],
  { readonly icon: LucideIcon; readonly tone: Tone; readonly word: string }
>

const StepList = ({
  steps,
  label,
}: {
  readonly steps: ReadonlyArray<GenericStep>
  readonly label: string
}) => {
  const t = useT(ComponentsMessages)
  return (
    <Timeline
      aria-label={label}
      items={ranked(steps).map(({ one: { title, state, detail }, key }) => {
        const { word, ...look } = STEPS[state]
        return { ...look, key, title, time: t(word), children: detail }
      })}
    />
  )
}

const LinkList = ({
  links,
  label,
}: {
  readonly links: ReadonlyArray<GenericLink>
  readonly label: string
}) => (
  <ul aria-label={label} className="flex flex-col gap-3">
    {ranked(links).map(({ one: { title, href, detail }, key }) => (
      <li key={key} className="min-w-0">
        <SafeLink href={href}>{title}</SafeLink>
        {detail === undefined ? null : <p className="text-small text-secondary">{detail}</p>}
      </li>
    ))}
  </ul>
)

/** What leads nowhere safe is only its words. */
const SafeLink = ({ href, children }: { readonly href: string; readonly children: ReactNode }) => {
  const t = useT(ComponentsMessages)
  const to = linkOf(href)
  if (to === null) return <span className="text-body text-primary">{children}</span>
  return (
    <a
      href={to}
      {...(isExternal(to) ? { target: "_blank", rel: "noreferrer noopener" } : {})}
      className={cx(
        "inline-flex max-w-full items-center gap-1.5 rounded-sm text-body font-medium text-link hover:underline",
        focusRing,
      )}
    >
      <span className="min-w-0 truncate">{children}</span>
      {isExternal(to) ? (
        <>
          <ExternalLink aria-hidden className="size-3.5 shrink-0 text-tertiary" />
          <span className="sr-only">({t("newTab")})</span>
        </>
      ) : null}
    </a>
  )
}

const Picture = ({ src, alt }: { readonly src: string; readonly alt: string }) =>
  isOwnImage(src) ? (
    <img src={src} alt={alt} loading="lazy" className="max-w-full rounded-lg" />
  ) : (
    <p className="flex items-center gap-2 text-body text-secondary">
      <ImageOff aria-hidden className="size-4 shrink-0 text-tertiary" />
      <SafeLink href={src}>{alt}</SafeLink>
    </p>
  )

const Deadline = ({ at, label }: { readonly at: number; readonly label: string | undefined }) => {
  const f = useFormatters()
  const now = useNow()
  const day = new Date(at)
  // It may come from anywhere: a date out of the calendar is none.
  if (Number.isNaN(day.getTime())) return label
  const isOver = at < now
  return (
    <div>
      <p
        className={cx(
          "text-[22px] leading-8 font-semibold tracking-tight",
          isOver ? "text-danger" : "text-primary",
        )}
      >
        {f.distance(at, now)}
      </p>
      <p className="mt-1 text-small text-secondary">
        {label === undefined ? null : `${label} · `}
        <time dateTime={day.toISOString()}>{f.longDate(at)}</time>
      </p>
    </div>
  )
}

const Comparison = ({
  choices,
  label,
  onChoose,
}: {
  readonly choices: ReadonlyArray<GenericChoice>
  readonly label: string
  readonly onChoose: ((index: number) => void) | undefined
}) => {
  const t = useT(ComponentsMessages)
  return (
    <div className="@container/choices">
      <ul
        aria-label={label}
        className={cx(
          "grid gap-3",
          choices.length > 2
            ? "@min-[40rem]/choices:grid-cols-3"
            : "@min-[28rem]/choices:grid-cols-2",
        )}
      >
        {ranked(choices).map(({ one, key }, at) => (
          <li
            key={key}
            className={cx(
              "flex min-w-0 flex-col gap-3 rounded-lg border p-4",
              one.advised === true ? "border-working-line bg-working-soft/40" : "border-default",
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 text-body font-semibold text-primary">{one.name}</h3>
              {one.advised === true ? <Badge tone="working">{t("choiceAdvised")}</Badge> : null}
            </div>
            {one.summary === undefined ? null : (
              <p className="text-body text-secondary">{one.summary}</p>
            )}
            <Points points={one.pros ?? []} icon={Plus} tone="success" label={t("choicePros")} />
            <Points points={one.cons ?? []} icon={Minus} tone="danger" label={t("choiceCons")} />
            {onChoose === undefined ? null : (
              <Button
                size="sm"
                variant={one.advised === true ? "primary" : "secondary"}
                className="mt-auto self-start"
                onClick={() => onChoose(at)}
              >
                {t("choicePick", { name: one.name })}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

const Points = ({
  points,
  icon: Icon,
  tone,
  label,
}: {
  readonly points: ReadonlyArray<string>
  readonly icon: LucideIcon
  readonly tone: Tone
  readonly label: string
}) =>
  points.length === 0 ? null : (
    <ul aria-label={label} className="flex flex-col gap-1.5 text-small text-secondary">
      {ranked(points).map(({ one, key }) => (
        <li key={key} className="flex gap-2">
          <Icon aria-hidden className={cx("mt-0.5 size-3.5 shrink-0", TONE_TEXT[tone])} />
          <span className="min-w-0">{one}</span>
        </li>
      ))}
    </ul>
  )
