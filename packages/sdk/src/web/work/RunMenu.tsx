import { Button, Menu, type MenuEntry, type Size } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { MapPin, MessageSquare, Play } from "lucide-react"
import { useState } from "react"
import type { ItemRef } from "../../work/index.ts"
import { SdkMessages } from "../messages.ts"
import { useLoadable } from "../query.ts"
import { runnablesAtom } from "./client.ts"
import { Launcher, type LaunchRequest, useLaunching } from "./Launcher.tsx"

export interface RunMenuProps {
  readonly item: ItemRef & { readonly title: string }
  readonly size?: Extract<Size, "sm" | "md"> | undefined
  /** "secondary" beside the main action of a page. */
  readonly variant?: "primary" | "secondary"
}

/** What can be started on an item: the agents and scripts that work on it, or a session. */
export const RunMenu = ({ item, size, variant = "primary" }: RunMenuProps) => {
  const t = useT(SdkMessages)
  const { value } = useLoadable(runnablesAtom)
  const [request, setRequest] = useState<LaunchRequest | null>(null)
  const launching = useLaunching() && request !== null
  const offered = (value?.runnables ?? []).filter(
    ({ offered: shown, on }) => shown && on.includes(item.store),
  )
  const entries = (ask: boolean): ReadonlyArray<MenuEntry> => [
    ...offered.map(({ kind, id, name, description, inputs }) => ({
      key: `${kind}:${id}`,
      label: name,
      description,
      icon: Play,
      onSelect: () =>
        setRequest({ target: { type: "runnable", kind, id }, name, inputs, item, ask }),
    })),
    ...(offered.length === 0 ? [] : [{ type: "separator" as const, key: "after" }]),
    {
      key: "session",
      label: t("session"),
      description: t("sessionHint"),
      icon: MessageSquare,
      onSelect: () =>
        setRequest({ target: { type: "session" }, name: t("session"), inputs: [], item, ask }),
    },
  ]
  return (
    <>
      <Menu
        align="end"
        aria-label={t("runOn", { title: item.title })}
        trigger={
          <Button variant={variant} size={size} icon={Play} pending={launching}>
            {t("run")}
          </Button>
        }
        items={[
          ...entries(false),
          { type: "separator", key: "where" },
          { key: "elsewhere", label: t("elsewhere"), icon: MapPin, items: entries(true) },
        ]}
      />
      <Launcher request={request} onClose={() => setRequest(null)} />
    </>
  )
}
