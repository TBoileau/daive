import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import { defineWebPlugin, TemplateBox, useLoadable } from "@daive/sdk/web"
import {
  actionIconOf,
  ComponentsMessages,
  List,
  Loadable,
  Meter,
  RelativeTime,
  Row,
} from "@daive/ui"
import { Generic, Markdown } from "@daive/ui/content"
import { useFormatters, useT, useText } from "@daive/ui/i18n/react"
import { Inbox } from "lucide-react"
import { core } from "../../shared/core.ts"
import { CoreMessages } from "../../shared/messages.ts"
import type { Quotas } from "../../shared/quotas.ts"
import { TemplateMessages } from "../../shared/templateMessages.ts"
import { waitingAtom } from "../home/client.ts"
import { useDrawnLimits } from "../quotas/Limits.tsx"
import { quotasAtom } from "../quotas/quotas.ts"
import { useApp } from "../shell/app.ts"
import { Drawing } from "./Drawing.tsx"
import { linkIn, momentOf } from "./momentOf.ts"

const useHead = ({ template }: Pick<TemplateGiven<unknown>, "template">, title = "") => {
  const text = useText()
  return { title: title || text(template.name), icon: actionIconOf(template.icon) }
}

const Waiting = (props: TemplateGiven<unknown>) => {
  const t = useT(TemplateMessages)
  const core = useT(CoreMessages)
  const text = useText()
  const { names, icons } = useApp()
  const { state, value, retry } = useLoadable(waitingAtom)
  const head = useHead(props)
  const allOf = (waiting: NonNullable<typeof value>) =>
    waiting.flatMap(({ plugin, items }) => items.map((item) => ({ ...item, plugin })))
  const count = value === undefined ? 0 : allOf(value).length
  return (
    <TemplateBox
      {...head}
      tint="amber"
      count={count === 0 ? undefined : count}
      state={state}
      padding="none"
      isEmpty={(waiting) => allOf(waiting).length === 0}
      empty={t("nothingWaits")}
      errorTitle={core("waitingUnreadable")}
      onRetry={retry}
    >
      {(waiting) => (
        <List
          variant="plain"
          aria-label={head.title}
          items={allOf(waiting).toSorted((a, b) => b.at - a.at)}
          getKey={({ plugin, id }) => `${plugin}/${id}`}
          renderRow={({ plugin, title, reason, href, at }) => {
            const Icon = icons.get(plugin) ?? Inbox
            const from = names.get(plugin)
            return (
              <Row
                href={href}
                leading={<Icon aria-hidden className="size-4 text-tertiary" />}
                title={title}
                meta={[from === undefined ? plugin : text(from), text(reason)]}
                trailing={<RelativeTime at={at} />}
              />
            )
          }}
        />
      )}
    </TemplateBox>
  )
}

const Quota = (props: TemplateGiven<unknown>) => {
  const t = useT(CoreMessages)
  const { state, retry } = useLoadable(quotasAtom)
  return (
    <TemplateBox
      {...useHead(props)}
      href="/settings/limits"
      state={state}
      isEmpty={({ windows }) => windows.length === 0}
      empty={t("quotasNone")}
      errorTitle={t("quotasUnreadable")}
      onRetry={retry}
    >
      {(quotas) => <Meters quotas={quotas} />}
    </TemplateBox>
  )
}

const Meters = ({ quotas }: { readonly quotas: Quotas }) => {
  const t = useT(ComponentsMessages)
  const f = useFormatters()
  const { windows, note } = useDrawnLimits(quotas)
  return (
    <div className="flex flex-col gap-4">
      {windows.map(({ key, label, share, elapsed, resets }) => (
        <Meter
          key={key}
          value={share}
          max={1}
          label={label}
          figure={f.percent(share)}
          valueText={t("limitUsed", { share: f.percent(share) })}
          mark={elapsed === undefined ? undefined : { share: elapsed, label: t("limitElapsed") }}
          hint={resets}
        />
      ))}
      <p className="text-small text-secondary">{note}</p>
    </div>
  )
}

const Text = (props: TemplateGiven<{ readonly title: string; readonly text: string }>) => {
  const t = useT(TemplateMessages)
  const { title, text } = props.inputs
  return (
    <TemplateBox
      {...useHead(props, title)}
      state={Loadable.ready(text)}
      isEmpty={(text) => text.trim() === ""}
      empty={t("noText")}
      errorTitle=""
    >
      {(text) => <Markdown source={text} variant="compact" />}
    </TemplateBox>
  )
}

const Links = (
  props: TemplateGiven<{ readonly title: string; readonly links: ReadonlyArray<string> }>,
) => {
  const t = useT(TemplateMessages)
  const head = useHead(props, props.inputs.title)
  return (
    <TemplateBox
      {...head}
      state={Loadable.ready(props.inputs.links)}
      isEmpty={(links) => links.length === 0}
      empty={t("noLink")}
      errorTitle=""
    >
      {(links) => (
        <Generic label={head.title} content={{ type: "links", links: links.map(linkIn) }} />
      )}
    </TemplateBox>
  )
}

const Deadline = (props: TemplateGiven<{ readonly title: string; readonly at: string }>) => {
  const t = useT(TemplateMessages)
  const head = useHead(props, props.inputs.title)
  return (
    <TemplateBox
      {...head}
      state={Loadable.ready(momentOf(props.inputs.at))}
      isEmpty={(at) => at === null}
      empty={t("noDate")}
      errorTitle=""
    >
      {(at) =>
        at === null ? null : <Generic label={head.title} content={{ type: "deadline", at }} />
      }
    </TemplateBox>
  )
}

/** What draws the templates of Daive itself. Its pages are in `coreContribution`. */
export const coreWeb = defineWebPlugin(core, {
  catalogs: [TemplateMessages],
  templates: {
    waiting: Waiting,
    quota: Quota,
    text: Text,
    links: Links,
    deadline: Deadline,
    drawing: Drawing,
  },
})
