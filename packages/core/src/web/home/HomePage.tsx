import { TemplateForm, TemplateSlot, templatesAtom, useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  ListSkeleton,
  Menu,
  Page,
  PageHeader,
  TemplateGrid,
  toast,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import type { GridPlace } from "@daive/ui/model"
import {
  Check,
  EllipsisVertical,
  LayoutDashboard,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react"
import { useCallback, useMemo, useRef, useState } from "react"
import type { Home, HomeTemplate } from "../../shared/home.ts"
import { CoreMessages } from "../../shared/messages.ts"
import { TemplateMessages } from "../../shared/templateMessages.ts"
import { useHome } from "./client.ts"
import { asksContent, useAddToHome } from "./TemplateChoice.tsx"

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
        {(read) => <Composed read={read} home={home} editing={editing} />}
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

const LEAST = { w: 1, h: 1 }

const Composed = ({
  read,
  home: { arrange, takeOff, putBack, setInputs, saving },
  editing,
}: {
  readonly read: typeof Home.Type
  readonly home: ReturnType<typeof useHome>
  readonly editing: boolean
}) => {
  const t = useT(TemplateMessages)
  const text = useText()
  const { value: all } = useLoadable(templatesAtom)
  // Shown where I put them at once, until the server says something else than what I did last.
  const [moved, setMoved] = useState<{
    readonly places: ReadonlyArray<GridPlace>
    /** What was read when the server had it; `null` while it does not. */
    readonly since: typeof Home.Type | null
  } | null>(null)
  const moves = useRef(0)
  const latest = useRef(read)
  latest.current = read
  const [changed, setChanged] = useState<HomeTemplate | null>(null)
  const byId = useMemo(() => new Map(read.templates.map((one) => [one.id, one])), [read])
  const infoOf = useCallback(
    (id: string) => all?.find((one) => one.id === byId.get(id)?.template),
    [all, byId],
  )
  const nameOf = (id: string) => {
    const name = infoOf(id)?.name ?? byId.get(id)?.name
    return name === undefined ? id : text(name)
  }
  const remove = async (id: string) => {
    const name = nameOf(id)
    if ((await takeOff({ payload: { id } })) === null) return
    toast({
      tone: "neutral",
      title: t("takenOff", { name }),
      action: { label: t("undo"), onClick: () => void putBack({ payload: { id } }) },
    })
  }
  const renderItem = useCallback(
    (id: string) => {
      const one = byId.get(id)
      if (one === undefined) return null
      const info = infoOf(id)
      const name = text(info?.name ?? one.name)
      const canChange =
        info !== undefined && Object.keys(info.inputs).length > 0 && !asksContent(info)
      return (
        <TemplateSlot
          template={one.template}
          inputs={one.inputs}
          name={text(one.name)}
          place="home"
          actions={
            <Menu
              align="end"
              trigger={
                <IconButton icon={EllipsisVertical} size="sm" label={t("menuOf", { name })} />
              }
              items={[
                ...(canChange
                  ? [
                      {
                        ...{ key: "change", label: t("change"), icon: SlidersHorizontal },
                        onSelect: () => setChanged(one),
                      },
                    ]
                  : []),
                { key: "off", label: t("takeOff"), icon: X, onSelect: () => void remove(id) },
              ]}
            />
          }
        />
      )
    },
    // `remove` only names it, as `infoOf` does.
    [byId, infoOf, text, t],
  )
  return (
    <>
      <TemplateGrid
        aria-label={t("homeGrid")}
        places={moved !== null && (moved.since ?? read) === read ? moved.places : read.templates}
        nameOf={nameOf}
        leastOf={(id) => infoOf(id)?.least ?? LEAST}
        renderItem={renderItem}
        editing={editing}
        onChange={async (places) => {
          moves.current += 1
          const move = moves.current
          setMoved({ places, since: null })
          const done = await arrange({ payload: { places } })
          // I moved another one meanwhile: that one says where they are.
          if (move !== moves.current) return
          setMoved(done === null ? null : { places, since: latest.current })
        }}
        onRemove={(id) => void remove(id)}
      />
      <TemplateForm
        key={changed?.id}
        template={changed === null ? null : (infoOf(changed.id) ?? null)}
        values={changed?.inputs ?? {}}
        submitLabel={t("save")}
        busy={saving}
        onSubmit={async (inputs) => {
          if (changed === null) return
          const done = await setInputs({ payload: { id: changed.id, inputs } })
          if (done !== null) setChanged(null)
        }}
        onClose={() => setChanged(null)}
      />
    </>
  )
}
