import { TemplateSlot } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  ConfirmDialog,
  EmptyState,
  ListSkeleton,
  Page,
  PageHeader,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Check, LayoutDashboard, Pencil, Plus, RotateCcw } from "lucide-react"
import { type ComponentProps, type ReactNode, useState } from "react"
import type { HomeTemplate } from "../../shared/home.ts"
import { CoreMessages } from "../../shared/messages.ts"
import { TemplateMessages } from "../../shared/templateMessages.ts"
import { ComposedGrid, type GridActions } from "./ComposedGrid.tsx"
import { useHome } from "./client.ts"
import { useAddToHome } from "./TemplateChoice.tsx"

/** What I want in sight when I open Daive. It is made of templates, and I make it mine. */
export const HomePage = () => {
  const t = useT(TemplateMessages)
  const core = useT(CoreMessages)
  const home = useHome()
  const { state, value, retry } = home
  const [editing, setEditing] = useState(false)
  const [resetting, setResetting] = useState(false)
  const { pick, dialogs } = useAddToHome({ quiet: true })
  const isEmpty = value?.templates.length === 0
  const actions: GridActions = {
    arrange: async (places) => (await home.arrange({ payload: { places } })) !== null,
    takeOff: async (id) => (await home.takeOff({ payload: { id } })) !== null,
    putBack: async (id) => (await home.putBack({ payload: { id } })) !== null,
    setInputs: async (id, inputs) => (await home.setInputs({ payload: { id, inputs } })) !== null,
    saving: home.saving,
  }
  return (
    <Page
      width="full"
      header={
        <PageHeader
          title={core("home")}
          documentTitle={core("home")}
          actions={
            <>
              {editing && value?.mine === true ? (
                <Button icon={RotateCcw} variant="ghost" onClick={() => setResetting(true)}>
                  {t("reset")}
                </Button>
              ) : null}
              <Button icon={Plus} onClick={pick}>
                {t("add")}
              </Button>
              {isEmpty && !editing ? null : (
                <Button
                  icon={editing ? Check : Pencil}
                  variant={editing ? "primary" : "secondary"}
                  onClick={() => setEditing(!editing)}
                >
                  {t(editing ? "done" : "edit")}
                </Button>
              )}
            </>
          }
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("homeUnreadable")}
        onRetry={retry}
        isEmpty={({ templates }) => templates.length === 0}
        empty={
          <EmptyState
            icon={LayoutDashboard}
            title={t("homeEmpty")}
            description={t("homeEmptyHint")}
            primary={
              <Button variant="primary" icon={Plus} onClick={pick}>
                {t("addTemplate")}
              </Button>
            }
          />
        }
      >
        {({ templates }) => (
          <ComposedGrid
            aria-label={t("homeGrid")}
            templates={templates}
            actions={actions}
            editing={editing}
            draw={drawAtHome}
          />
        )}
      </AsyncContent>
      {dialogs}
      <ConfirmDialog
        open={resetting}
        onOpenChange={setResetting}
        tone="danger"
        title={t("resetTitle")}
        body={t("resetBody")}
        confirmLabel={t("reset")}
        onConfirm={async () => {
          if ((await home.reset({ payload: undefined })) !== null) setEditing(false)
        }}
      />
    </Page>
  )
}

const AtHome = ({ one, menu }: { readonly one: HomeTemplate; readonly menu: ReactNode }) => (
  <TemplateSlot
    template={one.template}
    inputs={one.inputs}
    name={useText()(one.name)}
    place="home"
    actions={menu}
  />
)
const drawAtHome: ComponentProps<typeof ComposedGrid>["draw"] = (one, _, menu) => (
  <AtHome one={one} menu={menu} />
)
