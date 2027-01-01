import { realpathSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import type { CanUseTool, PermissionUpdate, Query } from "@anthropic-ai/claude-agent-sdk"
import { Failure } from "@daive/sdk/plugin"
import type { Document } from "@daive/sdk/server"
import { Deferred, Effect, Stream } from "effect"
import { EDITING, READING, type ToolRules } from "../../shared/toolRules.ts"

/** Where `path` leads once its links are followed, as far as it exists. */
const real = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    const parent = dirname(path)
    return parent === path ? path : join(real(parent), relative(parent, path))
  }
}

const within = (folder: string, path: string) =>
  resolve(folder, path.replace(/^~(?=$|[/\\])/, homedir()))

/** Whether a tool that reads is pointed out of the project. */
export const isOutside = (folder: string, tool: string, input: unknown) => {
  const { file_path, path, pattern } = input as Readonly<Record<string, unknown>>
  const given = file_path ?? path
  const start = within(folder, typeof given === "string" ? given : ".")
  // The files `Glob` finds are where its pattern says, `..` included.
  const end = tool === "Glob" && typeof pattern === "string" ? within(start, pattern) : start
  return [start, end].some((one) => {
    const way = relative(real(folder), real(one))
    return way === ".." || way.startsWith(`..${sep}`) || isAbsolute(way)
  })
}

type Rule = Extract<PermissionUpdate, { type: "addRules" }>["rules"][number]

const wordsOfRule = ({ toolName, ruleContent }: Rule) =>
  ruleContent === undefined ? toolName : `${toolName}(${ruleContent})`

type Context = Parameters<CanUseTool>[2]

/**
 * What “always” stands for: a call that gives the same words is then done without a question.
 * Claude Code says it again for each call, so nothing here reads a command or a path.
 */
export const rulesOf = (
  tool: string,
  {
    suggestions = [],
    suppressAlwaysAllowRule,
    autoModeUnchecked,
  }: Pick<Context, "suggestions" | "suppressAlwaysAllowRule" | "autoModeUnchecked">,
): ReadonlyArray<string> => {
  if (suppressAlwaysAllowRule || autoModeUnchecked || suggestions.length === 0) return []
  const others = suggestions.filter((one) => one.type !== "setMode" || one.mode !== "acceptEdits")
  // An edit of the project: out of it, Claude Code suggests to add a folder too.
  if (others.length === 0) return tool === "Bash" ? [] : [tool]
  const rules = others.map((one) =>
    one.type === "addRules" && one.behavior === "allow" ? one.rules.map(wordsOfRule) : null,
  )
  // All that is suggested, or nothing: a part would hide what the rest is about.
  return rules.includes(null) ? [] : rules.flatMap((some) => some ?? [])
}

/**
 * The rules as Claude Code keeps them. Whole, a tool for files would reach the entire computer: what
 * is allowed there is the project, which `canUseTool` sees to.
 */
export const permissionsOf = ({ allow, ask, deny }: ToolRules) => ({
  allow: allow.filter((rule) => !READING.includes(rule) && !EDITING.includes(rule)),
  ask: [...ask],
  deny: [...deny],
})

/** Lets Claude Code judge by itself what it does, where it can. */
export const turnAuto = Effect.fn("turnAuto")(function* (claude: Query) {
  const set = yield* Effect.tryPromise({
    try: () => claude.setPermissionMode("auto"),
    catch: Failure.from,
  })
  if (set?.mode !== "auto") {
    return yield* Failure.of("Claude Code has no auto mode for this model or this account.")
  }
})

/**
 * Keeps the rules of the person in force while Claude Code runs. `ruled` is done once they are:
 * nothing is said to it before. Given at launch, they would add up with the next ones.
 */
export const followRules = Effect.fn("followRules")(function* (
  claude: Query,
  rules: Pick<Document<ToolRules>, "get" | "changes">,
  settingsFor: (rules: ToolRules) => { readonly permissions: ReturnType<typeof permissionsOf> },
  ruled: Deferred.Deferred<void>,
) {
  const enforce = (now: ToolRules) =>
    Effect.tryPromise({
      try: () => claude.applyFlagSettings(settingsFor(now)),
      catch: Failure.from,
    })
  yield* rules.changes.pipe(
    Stream.runForEach((now) =>
      enforce(now).pipe(Effect.andThen(Deferred.succeed(ruled, undefined))),
    ),
    // One that cannot be told what I no longer allow must not go on.
    Effect.tapError(() => Effect.sync(() => claude.close())),
    Effect.catch((failure) => Effect.logWarning("Claude Code did not take the new rules", failure)),
    Effect.forkScoped,
  )
  return Effect.flatMap(rules.get, enforce)
})
