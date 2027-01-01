import { ErrorBoundary, Loadable, TemplateGone } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Result } from "effect"
import { createContext, type ReactNode, use, useMemo } from "react"
import type { TemplateComponent } from "../../contracts/ui/index.ts"
import type { Text } from "../../i18n/index.ts"
import { readInputs, shownAs, type TemplatePlace, type TemplateValues } from "../../plugin/index.ts"
import { SdkMessages } from "../messages.ts"
import { useLoadable } from "../query.ts"
import { templatesAtom } from "../work/client.ts"
import { BoxContext, TemplateBox } from "./TemplateBox.tsx"

/** What the page knows of the templates, without asking the server. */
export interface TemplateOfDaive {
  /** What draws one: `issues/live`. */
  readonly components: ReadonlyMap<string, TemplateComponent>
  /** The plugins of the project that do not run, by their name. */
  readonly off: ReadonlyMap<string, Text>
  /** What those plugins call their templates. */
  readonly names: ReadonlyMap<string, Text>
}
export const TemplateComponents = createContext<TemplateOfDaive>({
  components: new Map(),
  off: new Map(),
  names: new Map(),
})

export interface TemplateSlotProps {
  /** `issues.live`. One of mine is shown instead when I put it in its place. */
  readonly template: string
  readonly inputs?: TemplateValues
  readonly place: TemplatePlace
  /** As it was called when it was placed, for when it is not there any more. */
  readonly name?: string | undefined
  /** It is the page itself: no frame around it. */
  readonly bare?: boolean
  /** What the place adds: a menu to change it or to take it away. */
  readonly actions?: ReactNode
}

const NOTHING: TemplateValues = {}

/**
 * A template, wherever it goes. It reads the data of Daive by itself and follows them: whoever
 * places it has nothing to refresh. What is wrong with it is said in its place.
 */
export const TemplateSlot = ({
  template: id,
  inputs = NOTHING,
  place,
  name,
  bare = false,
  actions = null,
}: TemplateSlotProps) => {
  // By what is in them: an object written again where it is placed is the same inputs.
  const key = JSON.stringify(inputs)
  const box = useMemo(() => ({ bare, actions }), [bare, actions])
  return (
    <BoxContext value={box}>
      <Placed template={id} inputs={key} place={place} name={name} actions={actions} />
    </BoxContext>
  )
}

const Placed = ({
  template: id,
  inputs: key,
  place,
  name,
  actions,
}: Omit<TemplateSlotProps, "inputs" | "bare"> & { readonly inputs: string }) => {
  const t = useT(SdkMessages)
  const text = useText()
  const { components, off, names } = use(TemplateComponents)
  const { state, value: all, retry } = useLoadable(templatesAtom)
  const found = useMemo(() => {
    const asked = all?.find((one) => one.id === id)
    if (all === undefined || asked === undefined) return null
    const values: TemplateValues = JSON.parse(key)
    const other = shownAs(all, asked)
    const read = readInputs(other.inputs, values)
    // One that cannot show what this place has does not take it.
    return other === asked || Result.isSuccess(read)
      ? { shown: other, read }
      : { shown: asked, read: readInputs(asked.inputs, values) }
  }, [all, id, key])
  if (all === undefined) {
    return (
      <TemplateBox
        title={name ?? ""}
        state={state._tag === "Failed" ? state : Loadable.loading}
        errorTitle={t("templatesUnreadable")}
        onRetry={retry}
      >
        {() => null}
      </TemplateBox>
    )
  }
  const gone = (called: Text | undefined, reason: ReactNode) => (
    <TemplateGone
      name={called === undefined ? (name ?? id) : text(called)}
      reason={reason}
      actions={actions}
    />
  )
  if (found === null) {
    const plugin = off.get(id.split(".")[0] ?? "")
    return gone(
      names.get(id),
      plugin === undefined ? t("templateGone") : t("templateOff", { plugin: text(plugin) }),
    )
  }
  const { shown, read } = found
  const Drawn = components.get(`${shown.draws.plugin}/${shown.draws.name}`)
  if (Drawn === undefined) return gone(shown.name, t("templateUndrawn"))
  if (Result.isFailure(read)) {
    return gone(shown.name, t("templateMisses", { input: text(read.failure.label) }))
  }
  return (
    <ErrorBoundary
      // Another one, or the same with something else, starts afresh.
      key={`${shown.id} ${key}`}
      // In a frame, with the menu of its place: it can still be taken away.
      fallback={(error, again) => (
        <TemplateBox
          title={text(shown.name)}
          state={Loadable.failed(error instanceof Error ? error.message : String(error))}
          errorTitle={t("templateFailed")}
          onRetry={again}
        >
          {() => null}
        </TemplateBox>
      )}
    >
      <Drawn template={shown} inputs={read.success} place={place} />
    </ErrorBoundary>
  )
}
