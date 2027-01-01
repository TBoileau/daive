import { ChevronDown, ListFilter, Pencil, Plus, Trash2 } from "lucide-react"
import { type ReactNode, useRef, useState } from "react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { isComposing } from "../internal/isComposing.ts"
import { present } from "../internal/present.ts"
import { ComponentsMessages } from "../messages.ts"
import { Menu } from "../overlay/Menu.tsx"
import { Popover } from "../overlay/Popover.tsx"
import { Button } from "../primitives/Button.tsx"
import { IconButton } from "../primitives/IconButton.tsx"
import { Input } from "../primitives/Input.tsx"
import { Tabs } from "../primitives/Tabs.tsx"
import { ConditionEditor } from "./ConditionEditor.tsx"
import { type Condition, type ConditionField, isWhole } from "./conditions.ts"

export interface SavedView {
  readonly id: string
  readonly name: string
  readonly count?: number | undefined
  /** Made by the person: it can be renamed, saved over and removed. */
  readonly own?: boolean | undefined
}

export interface ViewBarProps {
  readonly views: ReadonlyArray<SavedView>
  readonly view: string
  readonly onView: (id: string) => void
  readonly fields: ReadonlyArray<ConditionField>
  /** What filters the list now: those of the view, or as changed since. */
  readonly conditions: ReadonlyArray<Condition>
  readonly onConditions: (conditions: ReadonlyArray<Condition>) => void
  /** They are not those the view was saved with. */
  readonly changed: boolean
  readonly onReset: () => void
  readonly onSave: (view: string) => void
  /** Gives whether it is done: until then, and when it is not, the name stays where it is typed. */
  readonly onSaveAs: (name: string) => Promise<boolean>
  readonly onRename: (view: string, name: string) => Promise<boolean>
  readonly onRemove: (view: string) => void
  /** At the end of the line: a search, a sort. */
  readonly end?: ReactNode
  readonly className?: string | undefined
}

/** The views of a store, what filters the one shown, and how to keep that as a view. */
export const ViewBar = ({
  views,
  view,
  onView,
  fields,
  conditions,
  onConditions,
  changed,
  onReset,
  onSave,
  onSaveAs,
  onRename,
  onRemove,
  end,
  className,
}: ViewBarProps) => {
  const t = useT(ComponentsMessages)
  /** The name being typed: of a new view, or of the one `view` names, whatever is shown by then. */
  const [naming, setNaming] = useState<{
    readonly view: string | null
    readonly name: string
  } | null>(null)
  const field = useRef<HTMLInputElement | null>(null)
  const shown = views.find((one) => one.id === view)
  const own = shown?.own === true
  const count = conditions.filter(isWhole).length
  const [saving, setSaving] = useState(false)
  const confirm = async () => {
    const name = naming?.name.trim() ?? ""
    if (naming === null || name === "" || saving) return
    setSaving(true)
    const done = await (naming.view === null ? onSaveAs(name) : onRename(naming.view, name))
      .catch(() => false)
      .finally(() => setSaving(false))
    // Another one may have been started meanwhile.
    if (done) setNaming((now) => (now === naming ? null : now))
  }
  return (
    <div className={cx("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2", className)}>
      <div className="flex min-w-0 items-center gap-1">
        <Tabs
          value={view}
          onChange={onView}
          aria-label={t("views")}
          items={views.map((one) => ({ value: one.id, label: one.name, count: one.count }))}
          className="min-w-0"
        />
        {own && shown !== undefined ? (
          <Menu
            align="start"
            nextFocus={field}
            trigger={
              <IconButton
                icon={ChevronDown}
                size="sm"
                label={t("viewOptions", { name: shown.name })}
              />
            }
            items={[
              {
                key: "rename",
                label: t("rename"),
                icon: Pencil,
                onSelect: () => setNaming({ view: shown.id, name: shown.name }),
              },
              {
                key: "remove",
                label: t("removeView"),
                icon: Trash2,
                tone: "danger",
                onSelect: () => onRemove(shown.id),
              },
            ]}
          />
        ) : null}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {naming === null ? (
          changed ? (
            <>
              <Button size="sm" variant="ghost" onClick={onReset}>
                {t("clearFilters")}
              </Button>
              {own ? (
                <Button size="sm" variant="secondary" onClick={() => onSave(view)}>
                  {t("save")}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                icon={Plus}
                onClick={() => setNaming({ view: null, name: "" })}
              >
                {t("saveAsView")}
              </Button>
            </>
          ) : null
        ) : (
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              void confirm()
            }}
          >
            <Input
              // Asked for by the button it replaces.
              autoFocus
              ref={field}
              size="sm"
              value={naming.name}
              onChange={(event) => setNaming({ ...naming, name: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !isComposing(event)) setNaming(null)
              }}
              placeholder={t("viewName")}
              aria-label={t("viewName")}
              className="w-44!"
            />
            <Button
              type="submit"
              size="sm"
              variant="primary"
              pending={saving}
              disabled={naming.name.trim() === ""}
            >
              {t("save")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setNaming(null)}>
              {t("cancel")}
            </Button>
          </form>
        )}
        <Popover
          align="end"
          aria-label={t("filters")}
          className="w-[640px] max-w-[calc(100vw-16px)] p-3"
          trigger={
            <Button size="sm" variant={count > 0 ? "secondary" : "ghost"} icon={ListFilter}>
              {count === 0 ? t("filters") : t("filtersOn", { count })}
            </Button>
          }
        >
          <ConditionEditor
            aria-label={t("filters")}
            fields={fields}
            conditions={conditions}
            onChange={onConditions}
            empty={t("noFilter")}
          />
        </Popover>
        {present(end) ? end : null}
      </div>
    </div>
  )
}
