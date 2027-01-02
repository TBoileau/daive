import type { WaitingItem } from "@daive/sdk/plugin"
import { List, RelativeTime, Row } from "@daive/ui"
import { useText } from "@daive/ui/i18n/react"
import { Inbox } from "lucide-react"
import { useApp } from "../shell/app.ts"

/** What waits for me, in lines: each opens where it is answered. */
export const WaitingList = ({
  items,
  variant,
  ...aria
}: {
  readonly items: ReadonlyArray<WaitingItem & { readonly plugin: string }>
  readonly variant?: "plain"
  readonly "aria-label": string
}) => {
  const text = useText()
  const { icons, names } = useApp()
  return (
    <List
      {...aria}
      {...(variant && { variant })}
      items={items}
      getKey={({ plugin, id }) => `${plugin}/${id}`}
      renderRow={({ plugin, title, reason, href, at }) => {
        const Icon = icons.get(plugin) ?? Inbox
        const from = names.get(plugin)
        return (
          <Row
            href={href}
            leading={<Icon aria-hidden className="size-4 text-tertiary" />}
            title={title}
            meta={[from === undefined ? plugin : text(from), text(reason)]}
            trailing={<RelativeTime at={at} />}
          />
        )
      }}
    />
  )
}
