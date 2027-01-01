import { abilitiesAtom, EffectBadge, hasWords, storesAtom, useLoadable } from "@daive/sdk/web"
import { SearchField } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Check, ChevronRight, Package } from "lucide-react"
import { type ReactNode, useMemo, useState } from "react"
import { callOf } from "../shared/insert.ts"
import { ScriptsMessages } from "../shared/messages.ts"
import type { Script } from "../shared/script.ts"

interface Function {
  readonly id: string
  /** As it is called: `act("issues.comment")`. */
  readonly name: string
  readonly help: string
  readonly snippet: string
  /** What the script must take for it: `act`. */
  readonly takes: string
  /** The action it may do from then on. */
  readonly action?: string
  readonly effect?: "read" | "write"
}

export type Inserted = Pick<Function, "snippet" | "takes" | "action">

interface Module {
  readonly id: string
  readonly name: string
  readonly functions: ReadonlyArray<Function>
}

const useModules = ({ inputs, on }: Script): ReadonlyArray<Module> => {
  const t = useT(ScriptsMessages)
  const text = useText()
  const { value: known } = useLoadable(abilitiesAtom)
  const { value: stores } = useLoadable(storesAtom)
  return useMemo(() => {
    const dotted = (object: string, name: string) =>
      /^[A-Za-z_]\w*$/.test(name) ? `${object}.${name}` : `${object}[${JSON.stringify(name)}]`
    const given = (name: string, takes: string, help: string, snippet = name): Function => ({
      ...{ id: name, name, takes, help, snippet },
    })
    const plugins = [...new Set((known?.actions ?? []).map(({ plugin }) => text(plugin)))]
    return [
      {
        id: "given",
        name: t("given"),
        functions: [
          ...inputs.map(({ name, label = name }) => given(dotted("inputs", name), "inputs", label)),
          given("item", "item", t("givenItem")),
          given("event", "event", t("givenEvent")),
          given("variables", "variables", t("givenVariables")),
          // biome-ignore lint/suspicious/noTemplateCurlyInString: a snippet
          given("log", "log", t("givenLog"), "log(${1})"),
        ],
      },
      ...(stores ?? [])
        .filter(({ id }) => on.includes(id))
        .map((store) => ({
          id: store.id,
          name: text(store.one),
          functions: [
            given("item?.title", "item", t("itemTitle")),
            ...store.fields.map(({ name, label }) =>
              given(
                dotted("item?.values", name).replace("values[", "values?.["),
                "item",
                text(label),
              ),
            ),
          ],
        })),
      ...plugins.map((plugin) => ({
        id: `plugin:${plugin}`,
        name: plugin,
        functions: (known?.actions ?? [])
          .filter((one) => text(one.plugin) === plugin)
          .map(
            (one): Function => ({
              ...{ id: one.id, action: one.id, name: one.id, takes: "act", effect: one.effect },
              ...{ help: one.help || text(one.title), snippet: callOf(one) },
            }),
          ),
      })),
    ]
  }, [inputs, on, known, stores, t, text])
}

/** What the script can use, each put in the code where the caret is. */
export const FunctionsPanel = ({
  value,
  onInsert,
}: {
  readonly value: Script
  readonly onInsert: (one: Inserted) => void
}) => {
  const t = useT(ScriptsMessages)
  const [search, setSearch] = useState("")
  const shown = useModules(value)
    .map((one) => ({
      ...one,
      functions: one.functions.filter(({ name, help }) => hasWords([name, help, one.name], search)),
    }))
    .filter(({ functions }) => functions.length > 0)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 p-2.5">
        <SearchField
          size="sm"
          value={search}
          onChange={setSearch}
          placeholder={t("searchFunctions")}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
        {shown.length === 0 ? (
          <p className="px-2 py-6 text-center text-small text-tertiary">{t("noFunction")}</p>
        ) : (
          shown.map(({ id, name, functions }) => (
            <Fold
              key={id}
              name={name}
              count={functions.length}
              isOpen={id === "given"}
              isForced={search !== ""}
            >
              {functions.map((one) => (
                <li key={one.id}>
                  <button
                    type="button"
                    title={t("insert", { name: one.name })}
                    onClick={() => onInsert(one)}
                    className="flex w-full min-w-0 flex-col gap-0.5 rounded-md py-1.5 pr-2 pl-7 text-left hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    <span className="flex w-full min-w-0 items-center gap-2">
                      <span className="truncate font-mono text-code-function text-mono-sm">
                        {one.name}
                      </span>
                      {one.effect === "write" ? <EffectBadge effect="write" /> : null}
                      {one.action !== undefined && value.actions.includes(one.action) ? (
                        <Check aria-label={t("allowed")} className="size-3.5 text-success" />
                      ) : null}
                    </span>
                    <span className="line-clamp-2 text-caption text-tertiary">{one.help}</span>
                  </button>
                </li>
              ))}
            </Fold>
          ))
        )}
      </div>
      <p className="shrink-0 border-t border-subtle px-3 py-2 text-caption text-tertiary">
        {t("functionsHint")}
      </p>
    </div>
  )
}

const Fold = ({
  name,
  count,
  isOpen,
  isForced,
  children,
}: {
  readonly name: string
  readonly count: number
  /** At first. */
  readonly isOpen: boolean
  /** Held open: a search shows all it found. */
  readonly isForced: boolean
  readonly children: ReactNode
}) => {
  const [open, setOpen] = useState(isOpen)
  const shown = open || isForced
  return (
    <section>
      <button
        type="button"
        aria-expanded={shown}
        onClick={() => setOpen(!shown)}
        className="flex h-8 w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 text-left hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus"
      >
        <ChevronRight
          aria-hidden
          className={`size-3.5 shrink-0 text-tertiary transition-transform duration-fast ${shown ? "rotate-90" : ""}`}
        />
        <Package aria-hidden className="size-3.5 shrink-0 text-accent" />
        <span className="truncate font-medium text-primary text-small">{name}</span>
        <span className="ml-auto text-caption text-tertiary tabular-nums">{count}</span>
      </button>
      {shown ? <ul>{children}</ul> : null}
    </section>
  )
}
