import { Field, LaunchDialog, PlacePicker, SchemaFields, Textarea, toast } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Result } from "effect"
import { Folder, FolderX } from "lucide-react"
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"
import { type SchemaFields as Inputs, type NamedSchemas, readerOf } from "../../schema/index.ts"
import {
  type ItemRef,
  type LaunchPlan,
  type LaunchTarget,
  placeIn,
  type RunPlace,
  ruleIsWhole,
  type WorkspaceRule,
} from "../../work/index.ts"
import { SdkMessages } from "../messages.ts"
import { navigate, stayed } from "../navigation.ts"
import { useLoadable, useRun } from "../query.ts"
import {
  launchAtom,
  planLaunchAtom,
  REACTIVITY,
  schemasAtom,
  storesAtom,
  workspacesAtom,
} from "./client.ts"
import { descriptorsOf, filledIn, isUnfinished } from "./descriptors.ts"
import { RuleEditor } from "./RuleEditor.tsx"

/** For who works in no workspace: no id is empty. */
const NOWHERE = ""

/** What someone asked to start. */
export interface LaunchRequest {
  readonly target:
    | { readonly type: "runnable"; readonly kind: string; readonly id: string }
    | { readonly type: "session" }
  /** "Code review". */
  readonly name: string
  readonly inputs: Inputs
  /** On what; `null` on nothing. */
  readonly item: (ItemRef & { readonly title: string }) | null
  /** Where it runs, when one knows; the rules say it otherwise. */
  readonly workspace?: string
  /** Ask where it runs, even when a rule says it. */
  readonly ask?: boolean
}

export interface LauncherProps {
  readonly request: LaunchRequest | null
  /** It started, or I gave up. */
  readonly onClose: () => void
}

/**
 * Starts what is asked at once when a rule finds its workspace and nothing else is missing, and
 * asks for the rest otherwise.
 */
export const Launcher = ({ request, onClose }: LauncherProps) => {
  const plan = useRun(planLaunchAtom)
  const launch = useLaunch()
  const current = useRef<LaunchRequest | null>(null)
  // Another may have been asked for while this one was starting.
  const finish = (asked: LaunchRequest) => {
    if (current.current === asked) onClose()
  }
  const [planned, setPlanned] = useState<{
    readonly request: LaunchRequest
    readonly plan: LaunchPlan
  } | null>(null)
  const begin = useEffectEvent(async (asked: LaunchRequest) => {
    const isLast = () => current.current === asked
    const done = await plan.run({
      payload: { item: refOf(asked.item), workspace: asked.workspace ?? null },
    })
    if (!isLast()) return
    if (done === null) return onClose()
    const { workspace, place } = done.value
    const whole = workspace !== null && asked.inputs.length === 0 && asked.ask !== true
    // A refusal is then shown in the dialog, where it can be put right.
    if (whole && (await launch.run(asked, { inputs: {}, workspace, place, rule: null }))) {
      return finish(asked)
    }
    if (isLast()) setPlanned({ request: asked, plan: done.value })
  })
  useEffect(() => {
    if (current.current === request) return
    current.current = request
    // It goes on when I leave the page: I asked for it.
    if (request !== null) void begin(request)
  }, [request])
  return planned === null || planned.request !== request ? null : (
    <LaunchForm {...planned} launch={launch} onClose={() => finish(planned.request)} />
  )
}

const refOf = (item: ItemRef | null): ItemRef | null =>
  item === null ? null : { store: item.store, id: item.id }

interface Chosen {
  readonly inputs: Extract<LaunchTarget, { readonly type: "runnable" }>["inputs"]
  readonly prompt?: string
  readonly workspace: string | null
  readonly place: RunPlace
  readonly rule: WorkspaceRule | null
}

/** Whether something is about to start: a second click would start it twice. */
export const useLaunching = () => {
  const plan = useRun(planLaunchAtom)
  const launch = useRun(launchAtom)
  return plan.pending || launch.pending
}

/** Gives whether it started; a toast says why it did not. */
const useLaunch = () => {
  const t = useT(SdkMessages)
  const { run, pending } = useRun(launchAtom)
  return {
    pending,
    run: async ({ target, name, item }: LaunchRequest, chosen: Chosen) => {
      const { inputs, prompt = "", ...where } = chosen
      const here = stayed()
      const done = await run({
        payload: {
          ...where,
          item: refOf(item),
          target:
            target.type === "session"
              ? { type: "session", prompt: prompt.trim() || null }
              : { ...target, inputs },
        },
        reactivityKeys: REACTIVITY,
      })
      if (done === null) return false
      // One talks in a session: it is opened. A run is followed from where it was started.
      if (target.type === "session" && here()) navigate(done.value)
      else toast({ tone: "success", title: t("started", { name }), href: done.value })
      return true
    },
  }
}

const NO_SCHEMAS: NamedSchemas = {}

const LaunchForm = ({
  request,
  plan: first,
  launch,
  onClose,
}: {
  readonly request: LaunchRequest
  readonly plan: LaunchPlan
  readonly launch: ReturnType<typeof useLaunch>
  readonly onClose: () => void
}) => {
  const t = useT(SdkMessages)
  const text = useText()
  const { value: work, state } = useLoadable(workspacesAtom)
  const { value: stores } = useLoadable(storesAtom)
  const { value: schemas = NO_SCHEMAS } = useLoadable(schemasAtom)
  const replan = useRun(planLaunchAtom)
  const [plan, setPlan] = useState(first)
  const { workspace, place, suggested: rule } = plan
  const [values, setValues] = useState<Readonly<Record<string, unknown>>>({})
  const [prompt, setPrompt] = useState("")
  const { item, name, inputs, target } = request
  const all = work?.workspaces ?? []
  const picked = all.find(({ id }) => id === workspace)
  const ruleKind =
    rule?.type === "kind" ? work?.ruleKinds.find(({ id }) => id === rule.kind) : undefined
  const store = stores?.find(({ id }) => id === item?.store)

  const last = useRef(workspace)
  const pick = async (id: string | null) => {
    last.current = id
    // What was planned is about the one before.
    setPlan((now) => ({ ...now, workspace: id, because: null, branch: null, suggested: null }))
    if (id === null || id === NOWHERE) return
    const done = await replan.run({ payload: { item: refOf(item), workspace: id } })
    if (done === null || last.current !== id) return
    setPlan({ ...done.value, workspace: id })
  }

  const drawn = useMemo(() => descriptorsOf(inputs, schemas), [inputs, schemas])
  const reader = useMemo(() => readerOf(inputs, schemas), [inputs, schemas])
  const given = filledIn(inputs, values, drawn)
  const read = reader(given)
  const missing = inputs.find((field) => field.required && given[field.name] === undefined)
  const unfinished = inputs.find((field) => isUnfinished(field, given))
  const disabledReason =
    workspace !== null && workspace !== NOWHERE && picked === undefined
      ? t("workspaceUnknown")
      : missing !== undefined
        ? t("inputMissing", { field: missing.label ?? missing.name })
        : unfinished !== undefined
          ? t("inputNotJson", { field: unfinished.label ?? unfinished.name })
          : Result.isFailure(read)
            ? t("inputWrong", { reason: text(read.failure.reason) })
            : undefined
  const shownPlace =
    picked === undefined
      ? "none"
      : placeIn(place === "none" ? "folder" : place, picked, plan.branch)

  return (
    <LaunchDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={t("start", { name })}
      description={item?.title}
      error={state._tag === "Failed" ? state.error : undefined}
      workspaces={[
        ...all.map(({ id, name: label, path, available }) => ({
          value: id,
          label,
          description: path,
          icon: Folder,
          disabledReason: available ? undefined : path,
        })),
        {
          value: NOWHERE,
          label: t("nowhere"),
          description: t("nowhereHint"),
          icon: FolderX,
        },
      ]}
      workspace={workspace}
      onWorkspaceChange={(id) => void pick(id)}
      because={plan.because === null ? undefined : text(plan.because)}
      rule={
        rule === null || store === undefined ? undefined : (
          <RuleEditor
            rule={rule}
            onChange={(suggested) => setPlan((now) => ({ ...now, suggested }))}
            store={store}
            kinds={work?.ruleKinds ?? []}
          />
        )
      }
      ruleRefused={rule !== null && !ruleIsWhole(rule, ruleKind) ? t("ruleEmpty") : undefined}
      place={
        picked === undefined || shownPlace === "none" ? undefined : (
          <PlacePicker
            value={shownPlace}
            onChange={(place) => setPlan((now) => ({ ...now, place }))}
            branch={plan.branch ?? undefined}
            notIsolated={picked.kind === "folder" ? t("notRepository") : undefined}
          />
        )
      }
      pending={launch.pending || replan.pending}
      disabledReason={disabledReason}
      onLaunch={(save) => {
        if (Result.isFailure(read)) return
        void launch
          .run(request, {
            inputs: read.success,
            prompt,
            workspace: workspace === NOWHERE ? null : workspace,
            place: shownPlace,
            rule: save ? rule : null,
          })
          .then((started) => {
            if (started) onClose()
          })
      }}
    >
      {inputs.length === 0 ? null : (
        <SchemaFields
          fields={drawn}
          values={values}
          onChange={(field, value) => setValues((now) => ({ ...now, [field]: value }))}
        />
      )}
      {target.type === "session" ? (
        <Field label={t("firstMessage")} help={t("firstMessageHint")}>
          {(ids) => (
            <Textarea
              id={ids.id}
              aria-describedby={ids.describedBy}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
            />
          )}
        </Field>
      ) : null}
    </LaunchDialog>
  )
}
