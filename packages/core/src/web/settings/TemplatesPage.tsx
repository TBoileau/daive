import type { TemplateInfo } from "@daive/sdk/plugin"
import { hasWords, templatesAtom, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  actionIconOf,
  Badge,
  EmptyState,
  IconButton,
  KindIcon,
  List,
  ListSkeleton,
  Menu,
  Row,
  SearchField,
  Section,
  toast,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { EllipsisVertical, House, Replace, SearchX, Undo2 } from "lucide-react"
import { useState } from "react"
import { CoreMessages } from "../../shared/messages.ts"
import { TemplateMessages } from "../../shared/templateMessages.ts"
import { othersFor, PickTemplate, useAddToHome } from "../home/TemplateChoice.tsx"
import { client } from "../work/client.ts"
import { SettingsFrame } from "./SettingsFrame.tsx"

/** Every template there is, by who brings it, and which is shown in the place of another. */
export const TemplatesPage = () => {
  const t = useT(TemplateMessages)
  const core = useT(CoreMessages)
  const text = useText()
  const { state, value: all = [], retry } = useLoadable(templatesAtom)
  const { run: replace } = useRun(client.mutation("ReplaceTemplate"))
  const { add, canAdd, dialogs } = useAddToHome()
  const [search, setSearch] = useState("")
  const [replaced, setReplaced] = useState<TemplateInfo | null>(null)
  const nameOf = (id: string | null) => {
    const one = all.find((other) => other.id === id)
    return one === undefined ? (id ?? "") : text(one.name)
  }
  const show = async (one: TemplateInfo, by: string) => {
    if ((await replace({ payload: { template: one.id, by } })) === null) return
    const name = text(one.name)
    toast({
      tone: "success",
      title: by === one.id ? t("broughtBack", { name }) : t("replaced", { name, by: nameOf(by) }),
      action: {
        label: t("undo"),
        onClick: () =>
          void replace({ payload: { template: one.id, by: one.replacedBy ?? one.id } }),
      },
    })
  }
  return (
    <SettingsFrame
      title={core("templates")}
      description={t("templatesHint")}
      current="/settings/templates"
    >
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder={t("searchTemplates")}
        aria-label={t("searchTemplates")}
      />
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("templatesUnreadable")}
        onRetry={retry}
      >
        {(all) => {
          const found = all.filter((one) =>
            hasWords([text(one.name), text(one.description), text(one.from)], search),
          )
          const sources = [...new Set(found.map(({ from }) => text(from)))]
          if (found.length === 0) {
            return (
              <EmptyState
                size="section"
                icon={SearchX}
                title={t("noTemplate")}
                description={t("noTemplateHint")}
              />
            )
          }
          return (
            <div className="flex flex-col gap-10">
              {sources.map((source) => {
                const own = found.filter(({ from }) => text(from) === source)
                return (
                  <Section key={source} title={source} count={own.length}>
                    <List
                      aria-label={source}
                      items={own}
                      getKey={({ id }) => id}
                      renderRow={(one) => {
                        const name = text(one.name)
                        const others = othersFor(one, all)
                        return (
                          <Row
                            leading={
                              <KindIcon
                                icon={actionIconOf(one.icon)}
                                tint="violet"
                                size={28}
                                label={name}
                              />
                            }
                            title={name}
                            badges={
                              one.replacedBy === null ? undefined : (
                                <Badge tone="accent">
                                  {t("shownInstead", { name: nameOf(one.replacedBy) })}
                                </Badge>
                              )
                            }
                            meta={text(one.description)}
                            controls={
                              canAdd(one) || others.length > 0 || one.replacedBy !== null ? (
                                <Menu
                                  align="end"
                                  trigger={
                                    <IconButton
                                      icon={EllipsisVertical}
                                      size="sm"
                                      label={t("menuOf", { name })}
                                    />
                                  }
                                  items={[
                                    ...(canAdd(one)
                                      ? [
                                          {
                                            ...{ key: "home", label: t("addToHome"), icon: House },
                                            onSelect: () => add(one),
                                          },
                                        ]
                                      : []),
                                    ...(others.length > 0
                                      ? [
                                          {
                                            ...{ key: "replace", label: t("showInstead") },
                                            icon: Replace,
                                            onSelect: () => setReplaced(one),
                                          },
                                        ]
                                      : []),
                                    ...(one.replacedBy === null
                                      ? []
                                      : [
                                          {
                                            ...{ key: "back", label: t("bringBack"), icon: Undo2 },
                                            onSelect: () => void show(one, one.id),
                                          },
                                        ]),
                                  ]}
                                />
                              ) : undefined
                            }
                          />
                        )
                      }}
                    />
                  </Section>
                )
              })}
            </div>
          )
        }}
      </AsyncContent>
      {dialogs}
      <PickTemplate
        title={replaced === null ? "" : t("insteadOf", { name: text(replaced.name) })}
        templates={replaced === null ? null : othersFor(replaced, all)}
        onPick={(by) => {
          if (replaced !== null) void show(replaced, by.id)
          setReplaced(null)
        }}
        onClose={() => setReplaced(null)}
      />
    </SettingsFrame>
  )
}
