import { ArrowLeft, SearchX } from "lucide-react"
import {
  Fragment,
  type ReactNode,
  useDeferredValue,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { KindIcon } from "../data/KindIcon.tsx"
import { cx, focusRingInset } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { EmptyState } from "../layout/EmptyState.tsx"
import { ComponentsMessages } from "../messages.ts"
import { Dialog } from "../overlay/Dialog.tsx"
import { Button } from "../primitives/Button.tsx"
import { holdsWords } from "../primitives/comboboxOptions.ts"
import { SearchField } from "../primitives/SearchField.tsx"
import type { LucideIcon, Tint } from "../types.ts"

/** A template one can pick, with words already in the language of the reader. */
export interface PickedTemplate {
  readonly id: string
  readonly name: string
  readonly description?: string | undefined
  readonly icon: LucideIcon
  readonly tint?: Tint | undefined
  /** What brings it: "Issues", "My templates". */
  readonly from: string
  /** What it shows: "An issue", "A list of Pull Requests". */
  readonly shows?: string | undefined
}

export interface TemplatePickerProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** "Add to the home page". */
  readonly title: ReactNode
  /** The best ones for the place first: their order is kept in each group. */
  readonly templates: ReadonlyArray<PickedTemplate>
  /** The template as it will look, usually a `TemplateFrame` with what it would show. */
  readonly renderPreview: (id: string) => ReactNode
  readonly onPick: (id: string) => void
}

/**
 * All the templates one can add, by what brings them, beside how each looks. In a narrow window
 * it is one, then the other.
 */
export const TemplatePicker = ({ open, onOpenChange, ...props }: TemplatePickerProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    title={props.title}
    size="xl"
    className="h-[640px] max-h-[85dvh]"
  >
    {open ? <Picker {...props} /> : null}
  </Dialog>
)

const Picker = ({
  templates,
  renderPreview,
  onPick,
}: Omit<TemplatePickerProps, "open" | "onOpenChange" | "title">) => {
  const t = useT(ComponentsMessages)
  const id = useId()
  const [search, setSearch] = useState("")
  const [looked, setLooked] = useState<string | null>(null)
  const found = templates.filter(({ name, from, shows = "", description = "" }) =>
    holdsWords(`${name} ${from} ${shows} ${description}`, search),
  )
  const groups = [...new Set(found.map(({ from }) => from))]
  // In a wide window something is always shown; in a narrow one, only what I opened.
  const shown = found.find((one) => one.id === looked) ?? found[0]
  // A preview may be slow: going down the list is not.
  const previewed = useDeferredValue(shown?.id)
  const isOpened = looked !== null && shown?.id === looked
  const box = useRef<HTMLDivElement | null>(null)
  const last = useRef<string | null>(null)
  // In a narrow window the list and the preview hide each other, with the button I pressed.
  useLayoutEffect(() => {
    const part = isOpened ? "back" : last.current
    last.current = looked
    if (part === null || document.activeElement?.checkVisibility() !== false) return
    box.current?.querySelector<HTMLElement>(`[data-part="${CSS.escape(part)}"]`)?.focus()
  }, [isOpened, looked])
  return (
    <div ref={box} className="grid h-full min-h-0 gap-6 md:grid-cols-[280px_minmax(0,1fr)]">
      <div className={cx("min-h-0 flex-col gap-3 md:flex", isOpened ? "hidden" : "flex")}>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder={t("templateSearch")}
          aria-label={t("templateSearch")}
        />
        <nav aria-label={t("templates")} className="min-h-0 flex-1 overflow-y-auto">
          {found.length === 0 ? (
            <EmptyState icon={SearchX} title={t("noMatch")} framed={false} />
          ) : (
            groups.map((from, at) => (
              <section key={from} aria-labelledby={`${id}-${at}`} className="pb-3">
                <h3 id={`${id}-${at}`} className="px-2 py-1.5 text-small font-medium text-tertiary">
                  {from}
                </h3>
                <ul>
                  {found
                    .filter((one) => one.from === from)
                    .map((one) => (
                      <li key={one.id}>
                        <button
                          type="button"
                          data-part={one.id}
                          aria-current={one.id === shown?.id ? "true" : undefined}
                          onClick={() => setLooked(one.id)}
                          onDoubleClick={() => onPick(one.id)}
                          className={cx(
                            "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-hover",
                            one.id === shown?.id && "md:bg-selected",
                            focusRingInset,
                          )}
                        >
                          <KindIcon icon={one.icon} tint={one.tint ?? "violet"} size={32} />
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate text-body font-medium text-primary">
                              {one.name}
                            </span>
                            {one.shows === undefined ? null : (
                              <span className="truncate text-small text-secondary">
                                {one.shows}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
              </section>
            ))
          )}
        </nav>
      </div>
      {shown === undefined ? null : (
        <section
          aria-label={shown.name}
          className={cx("min-h-0 min-w-0 flex-col gap-4 md:flex", isOpened ? "flex" : "hidden")}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-56">
              <Button
                size="sm"
                variant="ghost"
                icon={ArrowLeft}
                data-part="back"
                className="mb-2 -ml-2 md:hidden"
                onClick={() => setLooked(null)}
              >
                {t("templates")}
              </Button>
              <h3 className="text-heading font-semibold text-primary">{shown.name}</h3>
              {shown.description === undefined ? null : (
                <p className="mt-1 text-body text-secondary">{shown.description}</p>
              )}
            </div>
            <Button variant="primary" onClick={() => onPick(shown.id)}>
              {t("templateAdd")}
            </Button>
          </div>
          {/* It shows how it looks: what is in it is not used from here. */}
          <div
            inert
            className="min-h-0 flex-1 overflow-hidden rounded-xl border border-dashed border-strong bg-sunken p-4"
          >
            {previewed === undefined ? null : (
              // Each its own: one that failed does not fail the next.
              <Fragment key={previewed}>{renderPreview(previewed)}</Fragment>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
