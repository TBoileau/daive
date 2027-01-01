import { ExternalLink, X } from "lucide-react"
import { type ReactNode, useId } from "react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"

export interface SidePaneProps {
  readonly title: string
  /** Before its title: the icon of what it shows. */
  readonly icon?: ReactNode
  readonly description?: ReactNode
  /** Its own page. */
  readonly href?: string | undefined
  readonly actions?: ReactNode
  readonly onClose: () => void
  readonly children: ReactNode
  readonly className?: string | undefined
}

/** Something opened beside what one reads, usually in a pane of a `SplitPane`. */
export const SidePane = ({
  title,
  icon,
  description,
  href,
  actions,
  onClose,
  children,
  className,
}: SidePaneProps) => {
  const t = useT(ComponentsMessages)
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className={cx("flex h-full min-h-0 min-w-0 flex-col bg-surface", className)}
    >
      <header className="flex min-h-12 shrink-0 items-center gap-2 border-b border-subtle py-2 pr-2 pl-4">
        {icon}
        <div className="min-w-0 flex-1">
          <h2 id={id} className="truncate text-body font-medium text-primary">
            {title}
          </h2>
          {description === undefined ? null : (
            <p className="truncate text-small text-secondary">{description}</p>
          )}
        </div>
        {actions}
        {href === undefined ? null : (
          <IconButton
            icon={ExternalLink}
            size="sm"
            label={t("openPage", { name: title })}
            href={href}
          />
        )}
        <IconButton icon={X} size="sm" label={t("closeNamed", { name: title })} onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </section>
  )
}
