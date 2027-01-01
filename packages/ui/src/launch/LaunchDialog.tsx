import { Bookmark, Play } from "lucide-react"
import type { ReactNode } from "react"
import { Field } from "../forms/Field.tsx"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { ComponentsMessages } from "../messages.ts"
import { Banner } from "../overlay/Banner.tsx"
import { Dialog } from "../overlay/Dialog.tsx"
import { Button } from "../primitives/Button.tsx"
import { Combobox, type ComboboxOption } from "../primitives/Combobox.tsx"

export interface LaunchDialogProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** "Start Code review". */
  readonly title: string
  /** On what: the issue, the pull request. */
  readonly description?: ReactNode
  readonly tile?: ReactNode
  readonly workspaces: ReadonlyArray<ComboboxOption<string>>
  readonly workspace: string | null
  readonly onWorkspaceChange: (workspace: string | null) => void
  /** Why this workspace: the rule that found it. */
  readonly because?: ReactNode
  /** The rule to keep for the next time, as a form: with it, "Save and launch" is offered. */
  readonly rule?: ReactNode
  /** Why the rule cannot be saved as it is. */
  readonly ruleRefused?: string | undefined
  /** A `PlacePicker`. */
  readonly place?: ReactNode
  /** The inputs of what starts. */
  readonly children?: ReactNode
  /** `save`: keep the rule too. */
  readonly onLaunch: (save: boolean) => void
  readonly pending?: boolean | undefined
  readonly error?: ReactNode
  /** Why it cannot start yet, besides its workspace. */
  readonly disabledReason?: string | undefined
}

/**
 * What is asked before something starts: where, and with what. When no rule says which workspace
 * goes with the thing it starts on, one can keep the answer as a rule, or only launch.
 */
export const LaunchDialog = ({
  open,
  onOpenChange,
  title,
  description,
  tile,
  workspaces,
  workspace,
  onWorkspaceChange,
  because,
  rule,
  ruleRefused,
  place,
  children,
  onLaunch,
  pending = false,
  error,
  disabledReason,
}: LaunchDialogProps) => {
  const t = useT(ComponentsMessages)
  const blocked = workspace === null ? t("workspaceMissing") : disabledReason
  const keeps = present(rule)
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      tile={tile}
      size="lg"
      footer={
        <>
          <Button
            variant={keeps ? "secondary" : "primary"}
            icon={Play}
            disabledReason={blocked}
            pending={!keeps && pending}
            disabled={keeps && pending}
            onClick={() => onLaunch(false)}
          >
            {t("launch")}
          </Button>
          {keeps ? (
            <Button
              variant="primary"
              icon={Bookmark}
              pending={pending}
              disabledReason={blocked ?? ruleRefused}
              onClick={() => onLaunch(true)}
            >
              {t("saveAndLaunch")}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {present(error) ? <Banner tone="danger">{error}</Banner> : null}
        <Field label={t("workspace")} help={because}>
          {(ids) => (
            <Combobox
              id={ids.id}
              aria-describedby={ids.describedBy}
              options={workspaces}
              value={workspace}
              onChange={onWorkspaceChange}
              placeholder={t("workspacePick")}
            />
          )}
        </Field>
        {keeps ? (
          <section
            aria-label={t("ruleTitle")}
            className="flex flex-col gap-3 rounded-xl border border-working-line bg-working-soft/50 p-3"
          >
            <div className="flex flex-col">
              <h3 className="text-body font-medium text-primary">{t("ruleTitle")}</h3>
              <p className="text-small text-secondary">{t("ruleHelp")}</p>
            </div>
            {rule}
          </section>
        ) : null}
        {present(place) ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-body font-medium text-primary">{t("place")}</h3>
            {place}
          </div>
        ) : null}
        {children}
      </div>
    </Dialog>
  )
}
