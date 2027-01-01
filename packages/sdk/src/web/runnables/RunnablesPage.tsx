import {
  AsyncContent,
  Badge,
  Button,
  EmptyState,
  IconButton,
  List,
  ListSkeleton,
  type LucideIcon,
  Page,
  PageHeader,
  Row,
  Switch,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Play, Plus } from "lucide-react"
import type { FileProblems as Problems } from "../../plugin/index.ts"
import type { RunnableFile } from "../../work/index.ts"
import { FileProblems } from "../FileProblems.tsx"
import type { useLoadable } from "../query.ts"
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
}

/** Everything of one kind that runs, in the files of the project. */
export const RunnablesPage = <A extends RunnableFile>({
  kind,
  icon,
  words,
  files: { state, retry },
  hrefOf,
  newHref,
  onOffer,
}: RunnablesPageProps<A>) => {
  const t = useT(RunnableMessages)
  const text = useText()
  const { from, start, launcher } = useStart(kind)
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
        {({ found, problems }) => (
          <div className="flex flex-col gap-4">
            <FileProblems problems={problems} />
            <List
              aria-label={words.title}
              items={found}
              getKey={({ id }) => id}
              renderRow={(one) => {
                const items = from(one)
                return (
                  <Row
                    href={hrefOf(one.id)}
                    leading={<RunnableIcon {...one} fallback={icon} label={words.one} size={20} />}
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
                    meta={[one.description || one.file, items].filter(Boolean)}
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
          </div>
        )}
      </AsyncContent>
      {launcher}
    </Page>
  )
}
