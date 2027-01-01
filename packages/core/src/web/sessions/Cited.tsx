import { navigate, useLoadable } from "@daive/sdk/web"
import { referencesIn, writtenAs } from "@daive/sdk/work"
import {
  actionIconOf,
  DocumentTitleContext,
  ErrorBoundary,
  ReferenceChip,
  SidePane,
  SplitPane,
} from "@daive/ui"
import { useText } from "@daive/ui/i18n/react"
import { createContext, type ReactNode, use, useCallback, useMemo, useState } from "react"
import type { ThreadEntry } from "../../shared/sessions.ts"
import type { Cited } from "../../shared/work.ts"
import { useApp } from "../shell/app.ts"
import { routeAt } from "../shell/routes.ts"
import { citedAtom, citedIn } from "./references.ts"

interface Opened {
  readonly written: string | null
  readonly open: (cited: Cited) => void
}
const OpenedContext = createContext<Opened>({ written: null, open: ({ href }) => navigate(href) })

/** Something cited, by its name: a click opens it beside the conversation. */
const CitedChip = ({ cited }: { readonly cited: Cited }) => {
  const text = useText()
  const { written, open } = use(OpenedContext)
  return (
    <ReferenceChip
      icon={actionIconOf(cited.icon)}
      kind={text(cited.kind)}
      name={cited.title}
      state={cited.state ?? undefined}
      unavailable={!cited.available}
      open={written === writtenAs(cited)}
      onOpen={() => open(cited)}
    />
  )
}

const ChipsContext = createContext<ReadonlyMap<string, ReactNode>>(new Map())

/** Gives a conversation the names of all it points at. */
export const WithNames = ({
  entries,
  children,
}: {
  readonly entries: ReadonlyArray<ThreadEntry>
  readonly children: ReactNode
}) => {
  const { value } = useLoadable(citedAtom(citedIn(entries)))
  const [known, setKnown] = useState(value)
  // Another is asked for with one more in it: the names there are stay meanwhile.
  if (value !== undefined && value !== known) setKnown(value)
  const chips = useMemo(
    () =>
      new Map((known ?? []).map((cited) => [writtenAs(cited), <CitedChip key="" cited={cited} />])),
    [known],
  )
  return <ChipsContext value={chips}>{children}</ChipsContext>
}

/** What is cited, by its name; `undefined` for what never was. */
export const useChip = (written: string) => use(ChipsContext).get(written)

/** Finds what a text points at, for what draws it. What never was stays as it is written. */
export const useCited = () => {
  const chips = use(ChipsContext)
  return useCallback(
    (text: string) =>
      referencesIn(text).flatMap(({ from, to, ...one }) => {
        const chip = chips.get(writtenAs(one))
        return chip === undefined ? [] : [{ start: from, end: to, chip }]
      }),
    [chips],
  )
}

/** Words as they were typed, what they point at aside. */
export const CitedText = ({ children }: { readonly children: string }) => {
  const find = useCited()
  const parts: Array<ReactNode> = []
  let done = 0
  for (const { start, end, chip } of find(children)) {
    parts.push(children.slice(done, start), <span key={start}>{chip}</span>)
    done = end
  }
  return (
    <span className="break-words whitespace-pre-wrap">
      {parts}
      {children.slice(done)}
    </span>
  )
}

const sameTitle = () => document.title

/** A conversation, and what I open of it beside. */
export const WithReferences = ({ children }: { readonly children: ReactNode }) => {
  const text = useText()
  const [opened, setOpened] = useState<Cited | null>(null)
  const value = useMemo(
    (): Opened => ({
      written: opened === null ? null : writtenAs(opened),
      open: (cited) => {
        // A view is a list with what is in its address, which only its own page reads.
        if (cited.href.includes("?")) return navigate(cited.href)
        setOpened((before) =>
          before !== null && writtenAs(before) === writtenAs(cited) ? null : cited,
        )
      },
    }),
    [opened],
  )
  const Icon = actionIconOf(opened?.icon)
  return (
    <OpenedContext value={value}>
      <SplitPane
        id="references"
        className="min-h-0 flex-1"
        cover={860}
        panes={[
          { ...{ id: "conversation", default: "fill", min: 320 }, children },
          ...(opened === null
            ? []
            : [
                {
                  ...{ id: "reference", label: opened.title, default: 460, min: 320 },
                  children: (
                    <SidePane
                      title={opened.title}
                      description={text(opened.kind)}
                      icon={<Icon aria-hidden className="size-4 shrink-0 text-secondary" />}
                      href={opened.href}
                      onClose={() => setOpened(null)}
                    >
                      <PageAt key={opened.href} href={opened.href} />
                    </SidePane>
                  ),
                },
              ]),
        ]}
      />
    </OpenedContext>
  )
}

/** The page at an address, in a part of another: the window keeps its own title. */
const PageAt = ({ href }: { readonly href: string }) => {
  const route = routeAt(useApp().routes, href)
  if (route === undefined) return null
  return (
    <DocumentTitleContext value={sameTitle}>
      <ErrorBoundary resetKeys={[href]}>
        <route.page.component params={route.params} />
      </ErrorBoundary>
    </DocumentTitleContext>
  )
}
