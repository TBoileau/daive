import { Lock, Plus, X } from "lucide-react"
import { type ReactNode, useId, useRef } from "react"
import { List, Row } from "../data/List.tsx"
import { movedTo } from "../data/sortModel.ts"
import { useT } from "../internal/i18n.tsx"
import { useFocusKept } from "../internal/useFocusKept.ts"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"
import type { LucideIcon } from "../types.ts"

export interface MenuEntryOption {
  readonly key: string
  readonly label: string
  readonly icon: LucideIcon
  /** What it is, quiet: "Page", "From the app". */
  readonly hint?: ReactNode
}

export interface MenuEditorProps {
  /** All that may be in the menu. */
  readonly options: ReadonlyArray<MenuEntryOption>
  /** What is in it, by key, in its order. */
  readonly value: ReadonlyArray<string>
  /** The new `value`, to be given back at once. */
  readonly onChange: (keys: ReadonlyArray<string>) => void
  /** What stays at its end whatever I do. */
  readonly fixed?: ReadonlyArray<MenuEntryOption> | undefined
  /** When the menu is empty. */
  readonly empty?: ReactNode
  readonly "aria-label": string
}

/** What a menu holds, in the order I want, and what it could hold. */
export const MenuEditor = ({
  options,
  value,
  onChange,
  fixed = [],
  empty,
  ...aria
}: MenuEditorProps) => {
  const t = useT(ComponentsMessages)
  const id = useId()
  const box = useRef<HTMLDivElement | null>(null)
  const keepFocus = useFocusKept(box)
  const kept = value.flatMap((key) => options.find((option) => option.key === key) ?? [])
  const others = options.filter(({ key }) => !value.includes(key))

  const change = (key: string, keys: ReadonlyArray<string>) => {
    // The button just pressed goes with its row: the focus follows what was moved.
    keepFocus(key)
    onChange(keys)
  }
  /** What is not among the options now (what brings it is still loading) keeps its place. */
  const sorted = (moved: ReadonlyArray<string>) => {
    const next = [...moved]
    return value.map((key) => (moved.includes(key) ? (next.shift() ?? key) : key))
  }
  const face = ({ icon: Icon, label, hint }: MenuEntryOption) => ({
    // In the title: the grip takes the place before it.
    title: (
      <span className="inline-flex min-w-0 max-w-full items-center gap-2.5">
        <Icon aria-hidden className="size-4 shrink-0 text-secondary" />
        <span className="truncate">{label}</span>
        {hint === undefined ? null : (
          <span className="shrink-0 text-small font-normal text-tertiary">{hint}</span>
        )}
      </span>
    ),
    titleHint: label,
  })

  return (
    <div ref={box} className="@container">
      <div className="grid items-start gap-6 @2xl:grid-cols-2">
        <section aria-labelledby={`${id}-in`} className="flex min-w-0 flex-col gap-2">
          <h3 id={`${id}-in`} className="text-small font-medium text-secondary">
            {t("menuShown")}
          </h3>
          {kept.length === 0 ? (
            <p className="rounded-xl border border-default border-dashed px-4 py-3 text-small text-tertiary">
              {empty ?? t("menuEmpty")}
            </p>
          ) : (
            <List
              aria-label={aria["aria-label"]}
              items={kept}
              getKey={({ key }) => key}
              sortable={{
                nameOf: ({ label }) => label,
                onMove: async (keys, to) => {
                  const shown = kept.map(({ key }) => key)
                  onChange(sorted(movedTo(shown, keys, to.index)))
                  return null
                },
              }}
              renderRow={(option, { sort }) => (
                <Row
                  {...face(option)}
                  leading={sort?.handle}
                  controls={
                    <IconButton
                      data-focus={option.key}
                      icon={X}
                      size="sm"
                      label={t("menuRemove", { name: option.label })}
                      onClick={() =>
                        change(
                          option.key,
                          value.filter((key) => key !== option.key),
                        )
                      }
                    />
                  }
                />
              )}
            />
          )}
          {fixed.length === 0 ? null : (
            <List
              aria-label={t("menuFixed")}
              items={fixed}
              getKey={({ key }) => key}
              renderRow={(option) => (
                <Row
                  {...face(option)}
                  trailing={
                    <span className="flex items-center gap-1.5 text-small text-tertiary">
                      <Lock aria-hidden className="size-3.5" />
                      {t("menuStays")}
                    </span>
                  }
                />
              )}
            />
          )}
        </section>
        <section aria-labelledby={`${id}-out`} className="flex min-w-0 flex-col gap-2">
          <h3 id={`${id}-out`} className="text-small font-medium text-secondary">
            {t("menuOthers")}
          </h3>
          {others.length === 0 ? (
            <p className="px-1 py-3 text-small text-tertiary">{t("menuAll")}</p>
          ) : (
            <List
              aria-label={t("menuOthers")}
              items={others}
              getKey={({ key }) => key}
              renderRow={(option) => (
                <Row
                  {...face(option)}
                  controls={
                    <IconButton
                      data-focus={option.key}
                      icon={Plus}
                      size="sm"
                      label={t("menuAdd", { name: option.label })}
                      onClick={() => change(option.key, [...value, option.key])}
                    />
                  }
                />
              )}
            />
          )}
        </section>
      </div>
    </div>
  )
}
