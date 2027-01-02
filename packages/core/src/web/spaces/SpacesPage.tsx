import { FileProblems, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  Button,
  EmptyState,
  IconButton,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
  Section,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Bell, Orbit, Plus, Settings } from "lucide-react"
import { useState } from "react"
import { type ListedSpace, NEW_SPACE, SETTINGS_PAGE, spaceHref } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { activeOf, client, spacesAtom } from "./client.ts"
import { ActivityBadge, SpaceIcon } from "./look.tsx"
import { canNotify } from "./Notifier.tsx"
import { useCountOf } from "./SpaceButtons.tsx"

/** All the spaces: those that go on, and those I put away. */
export const SpacesPage = () => {
  const t = useT(SpacesMessages)
  const { state, retry } = useLoadable(spacesAtom)
  const add = (
    <Button variant="primary" icon={Plus} href={NEW_SPACE}>
      {t("newSpace")}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={t("spaces")}
          documentTitle={t("spaces")}
          description={t("spacesHint")}
          actions={add}
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("spacesUnreadable")}
        onRetry={retry}
        isEmpty={({ spaces, problems }) => spaces.length + problems.length === 0}
        empty={
          <EmptyState
            icon={Orbit}
            title={t("noSpace")}
            description={t("noSpaceHint")}
            primary={add}
          />
        }
      >
        {({ spaces, problems }) => {
          const archived = spaces.filter((one) => one.archived)
          return (
            <>
              <FileProblems problems={problems} />
              <AskToNotify />
              <SpaceList spaces={activeOf(spaces)} label={t("spaces")} />
              {archived.length === 0 ? null : (
                <Section title={t("archived")} count={archived.length}>
                  <SpaceList spaces={archived} label={t("archived")} />
                </Section>
              )}
            </>
          )
        }}
      </AsyncContent>
    </Page>
  )
}

/** A browser only asks after a click. */
const AskToNotify = () => {
  const t = useT(SpacesMessages)
  const [asked, setAsked] = useState(() => !canNotify() || Notification.permission !== "default")
  return asked ? null : (
    <Banner
      tone="info"
      icon={Bell}
      actions={
        <Button
          size="sm"
          onClick={async () => {
            await Notification.requestPermission()
            setAsked(true)
          }}
        >
          {t("letNotify")}
        </Button>
      }
    >
      {t("letNotifyHint")}
    </Banner>
  )
}

const SpaceList = ({
  spaces,
  label,
}: {
  readonly spaces: ReadonlyArray<ListedSpace>
  readonly label: string
}) => {
  const t = useT(SpacesMessages)
  const countOf = useCountOf()
  const { run: reopen } = useRun(client.mutation("ReopenSpace"))
  return spaces.length === 0 ? null : (
    <List
      aria-label={label}
      items={spaces}
      getKey={({ id }) => id}
      renderRow={(space) => (
        <Row
          href={spaceHref(space.id)}
          leading={<SpaceIcon space={space} size={24} />}
          title={space.name}
          badges={space.archived ? null : <ActivityBadge activity={space.activity} />}
          meta={[
            t("countSubjects", { count: space.subjects.length }),
            space.archived ? null : countOf(space)?.label,
          ].filter(Boolean)}
          controls={
            space.archived ? (
              <>
                <Button size="sm" onClick={() => void reopen({ payload: { id: space.id } })}>
                  {t("reopen")}
                </Button>
                <IconButton
                  icon={Settings}
                  size="sm"
                  label={t("settingsOf", { name: space.name })}
                  href={spaceHref(space.id, SETTINGS_PAGE)}
                />
              </>
            ) : undefined
          }
        />
      )}
    />
  )
}
