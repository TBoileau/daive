import {
  AsyncContent,
  Badge,
  Button,
  EmptyState,
  FilterButton,
  IconButton,
  List,
  ListSkeleton,
  type LucideIcon,
  Page,
  PageHeader,
  Row,
  SearchField,
  Switch,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Play, Plus, SearchX } from "lucide-react"
import type { FileProblems as Problems } from "../../plugin/index.ts"
import { hasWords, type RunnableFile } from "../../work/index.ts"
import { FileProblems } from "../FileProblems.tsx"
import { useFilters } from "../navigation.ts"
import { useLoadable } from "../query.ts"
import { storesAtom } from "../work/client.ts"
import { RunnableIcon } from "./look.tsx"
import { RunnableMessages } from "./messages.ts"
import { useStart } from "./useStart.tsx"

export interface RunnablesPageProps<A extends RunnableFile> {
  readonly kind: string
  readonly icon: LucideIcon
  /** "Agents", "Agent" and the sentence under the title. */
  readonly words: {
    readonly title: string
    readonly one: string
    readonly hint: string
    readonly add: string
    readonly none: string
    readonly noneHint: string
    readonly unreadable: string
  }
  readonly files: ReturnType<
    typeof useLoadable<{ readonly found: ReadonlyArray<A>; readonly problems: Problems }, unknown>
  >
  readonly hrefOf: (id: string) => string
  readonly newHref: string
  /** Shows it in the menus of what it works on, or hides it. */
  readonly onOffer: (one: A, offered: boolean) => void
  /** What its kind alone says of one: the model of an agent. */
  readonly more?: (one: A) => string | null
}

/** The filter of those that work on nothing: no store is called that. */
const ON_NOTHING = "-"
const shownIn = (query: URLSearchParams) => ({
  search: query.get("search") ?? "",
  on: query.get("on") ?? "",
})
const NONE: ReadonlyArray<never> = []

/** Everything of one kind that runs, in the files of the project. */
export const RunnablesPage = <A extends RunnableFile>({
  kind,
  icon,
  words,
  files: { state, value, retry },
  hrefOf,
  newHref,
  onOffer,
  more,
}: RunnablesPageProps<A>) => {
  const t = useT(RunnableMessages)
  const text = useText()
  const { from, start, launcher } = useStart(kind)
  const { value: stores = NONE } = useLoadable(storesAtom)
  const [{ search, on }, filter] = useFilters(shownIn)
  const all: ReadonlyArray<A> = value?.found ?? NONE
  const worksOn = (one: A, store: string) =>
    store === "" || (store === ON_NOTHING ? one.on.length === 0 : one.on.includes(store))
  const filters = [
    { value: "", label: t("everything") },
    ...stores.map(({ id, name }) => ({ value: id, label: text(name) })),
    { value: ON_NOTHING, label: t("onNothing") },
  ].flatMap((one) => {
    const count = all.filter((runnable) => worksOn(runnable, one.value)).length
    return count === 0 && one.value !== on ? [] : [{ ...one, count }]
  })
  const add = (
    <Button variant="primary" icon={Plus} href={newHref}>
      {words.add}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={words.title}
          documentTitle={words.title}
          description={words.hint}
          actions={add}
          toolbar={
            all.length === 0 ? undefined : (
              <>
                <SearchField
                  pageSearch
                  className="w-64!"
                  value={search}
                  onChange={(words) => filter({ search: words })}
                  placeholder={t("search")}
                />
                {filters.map((one) => (
                  <FilterButton
                    key={one.value}
                    label={one.label}
                    count={one.count}
                    active={one.value === on}
                    onClick={() => filter({ on: one.value })}
                  />
                ))}
              </>
            )
          }
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={words.unreadable}
        onRetry={retry}
        isEmpty={({ found, problems }) => found.length + problems.length === 0}
        empty={
          <EmptyState icon={icon} title={words.none} description={words.noneHint} primary={add} />
        }
      >
        {({ found, problems }) => {
          const shown = found.filter(
            (one) => worksOn(one, on) && hasWords([one.name, one.description, one.file], search),
          )
          return (
            <div className="flex flex-col gap-4">
              <FileProblems problems={problems} />
              {shown.length === 0 && found.length > 0 ? (
                <EmptyState
                  size="section"
                  icon={SearchX}
                  title={t("noMatch")}
                  description={t("noMatchHint")}
                />
              ) : (
                <List
                  aria-label={words.title}
                  items={shown}
                  getKey={({ id }) => id}
                  renderRow={(one) => {
                    const items = from(one)
                    return (
                      <Row
                        href={hrefOf(one.id)}
                        leading={
                          <RunnableIcon {...one} fallback={icon} label={words.one} size={28} />
                        }
                        title={one.name}
                        badges={
                          <>
                            {one.tool === null ? null : <Badge tone="info">{t("tool")}</Badge>}
                            {one.neverAlone === null ? null : (
                              <span title={text(one.neverAlone)}>
                                <Badge tone="warning">{t("onlyMe")}</Badge>
                              </span>
                            )}
                          </>
                        }
                        meta={one.description || one.file}
                        details={[items ?? t("onNothing"), more?.(one), signatureOf(one)]}
                        controls={
                          items === null ? (
                            <IconButton
                              icon={Play}
                              size="sm"
                              label={t("start", { name: one.name })}
                              onClick={() => start(one)}
                            />
                          ) : (
                            <Switch
                              checked={one.offered}
                              label={t("shownInMenus", { name: one.name })}
                              labelHidden
                              onChange={(offered) => onOffer(one, offered)}
                            />
                          )
                        }
                      />
                    )
                  }}
                />
              )}
            </div>
          )
        }}
      </AsyncContent>
      {launcher}
    </Page>
  )
}

/** What it starts with and gives back: `branch, depth → verdict`. */
const signatureOf = ({ inputs, outputs }: Pick<RunnableFile, "inputs" | "outputs">) => {
  const names = (fields: RunnableFile["inputs"]) => fields.map(({ name }) => name).join(", ")
  return inputs.length + outputs.length === 0 ? null : (
    <span key="signature" className="font-mono text-mono-sm">
      {names(inputs) || "()"}
      {outputs.length === 0 ? null : ` → ${names(outputs)}`}
    </span>
  )
}
