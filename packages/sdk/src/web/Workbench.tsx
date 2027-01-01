import {
  Badge,
  Button,
  Page,
  PageHeader,
  type PageHeaderProps,
  type TabItem,
  Tabs,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Check, RotateCcw } from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { SdkMessages } from "./messages.ts"

export interface WorkbenchProps
  extends Pick<PageHeaderProps, "title" | "documentTitle" | "breadcrumb" | "leading" | "status"> {
  readonly tabs: ReadonlyArray<TabItem>
  readonly tab: string
  readonly onTab: (tab: string) => void
  readonly dirty: boolean
  readonly pending: boolean
  /** Why it cannot be saved yet. */
  readonly disabledReason?: string | undefined
  /** For a new one: "Create it". */
  readonly createLabel?: string | undefined
  readonly onSave: () => void
  readonly onDiscard: () => void
  /** Before what saves. */
  readonly actions?: ReactNode
  readonly children: ReactNode
}

/** Writes code on the whole height of the page, with what is said about it in tabs. */
export const Workbench = ({
  tabs,
  tab,
  onTab,
  dirty,
  pending,
  disabledReason,
  createLabel,
  onSave,
  onDiscard,
  actions,
  children,
  ...header
}: WorkbenchProps) => {
  const t = useT(SdkMessages)
  const isNew = createLabel !== undefined
  const save = useRef(onSave)
  save.current = onSave
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return
      // The code answers it itself while I type there.
      const isHandled = event.defaultPrevented
      event.preventDefault()
      if (!isHandled) save.current()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])
  return (
    <Page
      width="fill"
      header={
        <PageHeader
          {...header}
          size="detail"
          sticky={false}
          status={
            <>
              {header.status}
              {isNew ? null : (
                <Badge tone={dirty ? "warning" : "neutral"}>{t(dirty ? "unsaved" : "saved")}</Badge>
              )}
            </>
          }
          actions={
            <>
              {dirty ? <Discard onDiscard={onDiscard} /> : null}
              {actions}
              <Button
                variant="primary"
                icon={Check}
                shortcut="Mod+S"
                showShortcut
                pending={pending}
                disabled={!dirty && !isNew}
                disabledReason={disabledReason}
                onClick={onSave}
              >
                {createLabel ?? t("save")}
              </Button>
            </>
          }
          toolbar={
            <Tabs
              className="min-w-0 flex-1"
              aria-label={header.documentTitle}
              value={tab}
              onChange={onTab}
              items={tabs}
            />
          }
        />
      }
    >
      {children}
    </Page>
  )
}

/** How long the second click is awaited. */
const CONFIRM_DELAY_MS = 4000

/** Asked twice: the undo of the code does not bring the rest back. */
const Discard = ({ onDiscard }: { readonly onDiscard: () => void }) => {
  const t = useT(SdkMessages)
  const [isAsked, setAsked] = useState(false)
  useEffect(() => {
    if (!isAsked) return
    const timer = setTimeout(() => setAsked(false), CONFIRM_DELAY_MS)
    return () => clearTimeout(timer)
  }, [isAsked])
  return (
    <Button
      variant={isAsked ? "danger-solid" : "ghost"}
      icon={RotateCcw}
      onClick={() => {
        setAsked(!isAsked)
        if (isAsked) onDiscard()
      }}
    >
      {t(isAsked ? "discardSure" : "discard")}
    </Button>
  )
}

/** Whether something has room beside the code: it would cover it otherwise. */
export const hasRoomBeside = () => window.matchMedia("(min-width: 1100px)").matches

/** A tab of a workbench that is a form rather than code. Hidden, it keeps what its fields hold. */
export const WorkbenchForm = ({
  label,
  shown,
  children,
}: {
  /** The one of its tab. */
  readonly label: string
  readonly shown: boolean
  readonly children: ReactNode
}) => {
  // Drawn from its first visit on: the code is typed faster without.
  const [isVisited, setVisited] = useState(shown)
  if (shown && !isVisited) setVisited(true)
  return (
    <div
      role="tabpanel"
      aria-label={label}
      className="@container min-h-0 flex-1 overflow-y-auto"
      hidden={!shown}
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-5 px-5 py-6 lg:px-6">
        {isVisited ? children : null}
      </div>
    </div>
  )
}
