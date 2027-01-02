import type { PageProps } from "@daive/sdk/contracts/ui"
import { navigate, useDraft, useLoadable, useRun } from "@daive/sdk/web"
import { AsyncContent, Banner, Button, EmptyState, ListSkeleton, Page, PageHeader } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Archive, Orbit } from "lucide-react"
import {
  type ComposedSpace,
  HOME_PAGE,
  type ListedSpace,
  ORCHESTRATOR_PAGE,
  SETTINGS_PAGE,
  spaceHref,
} from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { client, spacesAtom } from "./client.ts"
import { SpaceIcon } from "./look.tsx"
import { OrchestratorPage } from "./OrchestratorPage.tsx"
import { PageView } from "./PageView.tsx"
import { SpaceForm } from "./SpaceForm.tsx"
import { SpaceSettings } from "./SpaceSettings.tsx"

const EMPTY: ComposedSpace = {
  ...{ name: "", icon: "orbit", color: null, count: { type: "progress" } },
  ...{ subjects: [], views: [], menu: [HOME_PAGE, ORCHESTRATOR_PAGE] },
}

/** A space made here. Its orchestrator starts with what I say to it. */
export const NewSpacePage = () => {
  const t = useT(SpacesMessages)
  const draft = useDraft<ComposedSpace, null>(EMPTY, null)
  const save = useRun(client.mutation("SaveSpace"))
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("spaces"), href: "/spaces" }]}
          title={t("newSpace")}
          documentTitle={t("newSpace")}
          description={t("newSpaceHint")}
          leading={<SpaceIcon space={draft.value} />}
        />
      }
    >
      <SpaceForm
        isNew
        draft={draft}
        pending={save.pending}
        onSave={async () => {
          const done = await save.run({ payload: { id: null, was: null, space: draft.value } })
          if (done !== null) navigate(spaceHref(done.value, ORCHESTRATOR_PAGE))
        }}
      />
    </Page>
  )
}

/** A page of a space: its first, one of mine, its orchestrator, its settings. */
export const SpacePage = ({ params: { id, page = HOME_PAGE } }: PageProps) => {
  const t = useT(SpacesMessages)
  const { state, retry } = useLoadable(spacesAtom)
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("spacesUnreadable")}
      onRetry={retry}
    >
      {({ spaces }) => {
        const space = spaces.find((one) => one.id === id)
        return space === undefined ? (
          <EmptyState icon={Orbit} title={t("unknownSpace")} />
        ) : (
          <Shown key={`${space.id} ${page}`} space={space} page={page} />
        )
      }}
    </AsyncContent>
  )
}

const Shown = ({ space, page }: { readonly space: ListedSpace; readonly page: string }) => {
  const t = useT(SpacesMessages)
  const banner = <End space={space} />
  if (page === ORCHESTRATOR_PAGE) return <OrchestratorPage space={space} banner={banner} />
  if (page === SETTINGS_PAGE) return <SpaceSettings space={space} banner={banner} />
  const mine = space.pages.find(({ id }) => id === page)
  if (page !== HOME_PAGE && mine === undefined) {
    return <EmptyState icon={Orbit} title={t("unknownPage")} />
  }
  return <PageView space={space} page={mine ?? null} banner={banner} />
}

/** Offers to put away a space that is over, or to open again one that was put away. */
const End = ({ space: { id, over, archived } }: { readonly space: ListedSpace }) => {
  const t = useT(SpacesMessages)
  const archive = useRun(client.mutation("ArchiveSpace"))
  const reopen = useRun(client.mutation("ReopenSpace"))
  if (!archived && !over) return null
  const { run, pending } = archived ? reopen : archive
  return (
    <Banner
      tone={archived ? "neutral" : "success"}
      icon={Archive}
      actions={
        <Button size="sm" pending={pending} onClick={() => void run({ payload: { id } })}>
          {t(archived ? "reopen" : "archive")}
        </Button>
      }
    >
      {t(archived ? "isArchived" : "isOver")}
    </Banner>
  )
}
