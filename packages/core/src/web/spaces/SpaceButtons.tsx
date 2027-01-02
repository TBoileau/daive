import { useLoadable, usePath } from "@daive/sdk/web"
import { actionIconOf, RailButton, SpaceButton } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Plus } from "lucide-react"
import { type ListedSpace, NEW_SPACE, ORCHESTRATOR_PAGE, spaceHref } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { activeOf, spacesAtom, useCurrentSpace } from "./client.ts"

/** The number of a space, and what it counts. */
export const useCountOf = () => {
  const t = useT(SpacesMessages)
  return ({ count, counted }: Pick<ListedSpace, "count" | "counted">) => {
    if (counted === null) return undefined
    const { value, of } = counted
    if (of !== null) return { value: of - value, label: t("progressOf", { done: value, of }) }
    return {
      value,
      label:
        count.type === "view" ? t("inView", { count: value }) : t("waitHere", { count: value }),
    }
  }
}

/** A button for each space that goes on, on every page. What waits in one opens where it waits. */
export const SpaceButtons = () => {
  const t = useT(SpacesMessages)
  const countOf = useCountOf()
  const path = usePath()
  const { space: current } = useCurrentSpace(path)
  const { value } = useLoadable(spacesAtom)
  return (
    <>
      {activeOf(value?.spaces ?? []).map((space) => (
        <SpaceButton
          key={space.id}
          label={space.name}
          href={spaceHref(
            space.id,
            space.activity === "waiting" && current?.id !== space.id
              ? ORCHESTRATOR_PAGE
              : undefined,
          )}
          icon={actionIconOf(space.icon)}
          color={space.color}
          state={space.activity}
          count={countOf(space)}
          current={current?.id === space.id}
        />
      ))}
      <RailButton icon={Plus} label={t("newSpace")} href={NEW_SPACE} current={path === NEW_SPACE} />
    </>
  )
}
