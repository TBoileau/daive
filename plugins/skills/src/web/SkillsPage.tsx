import { FileProblems, hasWords, useFilters, useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  Chip,
  EmptyState,
  FilterMenu,
  GroupLabel,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
  SearchField,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Plus, SearchX, Sparkles } from "lucide-react"
import { useState } from "react"
import { SkillsMessages } from "../shared/messages.ts"
import { isReadOnly, PLACE_KINDS, type Skill, skillHref } from "../shared/skill.ts"
import { skillsAtom } from "./client.ts"
import { PLACE_ICONS, usePlaceName } from "./look.ts"
import { NewSkillDialog } from "./NewSkillDialog.tsx"

const NONE: ReadonlyArray<Skill> = []

const shownIn = (query: URLSearchParams) => ({
  search: query.get("search") ?? "",
  /** The ids of places, in JSON: a name may hold any character. */
  from: query.get("from") ?? "",
})
const idsIn = (from: string): ReadonlyArray<string> => {
  try {
    const ids: unknown = JSON.parse(from)
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : []
  } catch {
    return []
  }
}

/** Every skill Claude Code reads here, by where it comes from. */
export const SkillsPage = () => {
  const t = useT(SkillsMessages)
  const nameOf = usePlaceName()
  const [{ search, from }, change] = useFilters(shownIn)
  const [creating, setCreating] = useState(false)
  const { state, value, retry } = useLoadable(skillsAtom)
  const all = value?.skills ?? NONE
  const chosen = idsIn(from)
  const places = [...new Map(all.map(({ place }) => [place.id, place])).values()].toSorted(
    (a, b) =>
      PLACE_KINDS.indexOf(a.kind) - PLACE_KINDS.indexOf(b.kind) || a.name.localeCompare(b.name),
  )
  const shown = places.flatMap(({ id }) =>
    chosen.length > 0 && !chosen.includes(id)
      ? []
      : all.filter(
          ({ place, command, description }) =>
            place.id === id && hasWords([command, description ?? ""], search),
        ),
  )
  const add = (
    <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
      {t("newSkill")}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={t("skills")}
          documentTitle={t("skills")}
          description={t("hint")}
          actions={add}
          toolbar={
            <>
              <SearchField
                pageSearch
                className="w-64!"
                value={search}
                onChange={(words) => change({ search: words })}
                placeholder={t("searchPlaceholder")}
              />
              <FilterMenu
                label={t("from")}
                searchFrom={8}
                value={chosen}
                onChange={(ids) => change({ from: ids.length === 0 ? "" : JSON.stringify(ids) })}
                options={places.map((place) => {
                  const Icon = PLACE_ICONS[place.kind]
                  return {
                    value: place.id,
                    label: nameOf(place),
                    leading: <Icon aria-hidden className="size-4 text-tertiary" />,
                    count: all.filter((skill) => skill.place.id === place.id).length,
                  }
                })}
              />
            </>
          }
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("unreadable")}
        onRetry={retry}
        isEmpty={({ skills, problems }) => skills.length + problems.length === 0}
        empty={
          <EmptyState icon={Sparkles} title={t("none")} description={t("noneHint")} primary={add} />
        }
      >
        {({ problems }) => (
          <div className="flex flex-col gap-4">
            <FileProblems problems={problems} />
            {shown.length === 0 && all.length > 0 ? (
              <EmptyState
                size="section"
                icon={SearchX}
                title={t("noMatch")}
                description={t("noMatchHint")}
              />
            ) : (
              <List
                aria-label={t("skills")}
                items={shown}
                getKey={({ id }) => id}
                grouped={({ place }) => place.id}
                groupLabel={(group, count, id) => {
                  const place = places.find((one) => one.id === group)
                  return place === undefined ? null : (
                    <GroupLabel id={id} count={count} icon={PLACE_ICONS[place.kind]}>
                      {nameOf(place)}
                    </GroupLabel>
                  )
                }}
                renderRow={(skill) => (
                  <Row
                    href={skillHref(skill.id)}
                    leading={<Sparkles aria-hidden className="size-4 text-tertiary" />}
                    title={skill.command}
                    badges={isReadOnly(skill) ? <Chip>{t("readOnly")}</Chip> : null}
                    meta={
                      skill.description === null
                        ? t("whatForUnread")
                        : skill.description || t("noDescription")
                    }
                  />
                )}
              />
            )}
          </div>
        )}
      </AsyncContent>
      {creating ? (
        <NewSkillDialog places={value?.places ?? []} onClose={() => setCreating(false)} />
      ) : null}
    </Page>
  )
}
