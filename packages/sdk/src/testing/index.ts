import { Effect, Layer, Stream, SubscriptionRef } from "effect"
import { FetchHttpClient } from "effect/http"
import { Failure, initialOf, type SettingsSpec, type ValuesOf } from "../plugin/index.ts"
import {
  Actions,
  Changes,
  ClaudeFolders,
  Contracts,
  Credentials,
  Documents,
  Events,
  PluginContext,
  ProjectFiles,
  Runner,
  Settings,
  Waiting,
} from "../server/index.ts"

/** Documents kept nowhere: each test starts from nothing. */
const memory: Documents["Service"] = {
  open: Effect.fnUntraced(function* (_name, _schema, initial) {
    const value = yield* SubscriptionRef.make(initial)
    return {
      get: SubscriptionRef.get(value),
      changes: SubscriptionRef.changes(value),
      update: (change) => SubscriptionRef.updateAndGet(value, change),
    }
  }),
}

/** Files of a project that is not on the disk. */
export const memoryFiles = (given: Readonly<Record<string, string>> = {}) => {
  const files = new Map(Object.entries(given))
  const layer = Layer.succeed(
    ProjectFiles,
    ProjectFiles.of({
      open: (folder, extension) =>
        Effect.sync(() => {
          const prefix = `daive/${folder}/`
          const fileOf = (name: string) => `${prefix}${name}${extension}`
          const nothing = (name: string) => Failure.of(`There is no ${fileOf(name)}.`)
          return {
            all: Effect.sync(() =>
              [...files]
                .filter(([file]) => file.startsWith(prefix) && file.endsWith(extension))
                .map(([file, content]) => ({
                  name: file.slice(prefix.length, -extension.length),
                  file,
                  content,
                  version: content,
                }))
                .toSorted((a, b) => a.name.localeCompare(b.name)),
            ),
            read: (name) =>
              Effect.suspend(() => {
                const content = files.get(fileOf(name))
                return content === undefined
                  ? Effect.fail(nothing(name))
                  : Effect.succeed({ name, file: fileOf(name), content, version: content })
              }),
            write: (name, content, was) =>
              Effect.suspend(() => {
                if ((files.get(fileOf(name)) ?? null) !== was) {
                  return Effect.fail(Failure.of(`${fileOf(name)} changed since it was read.`))
                }
                files.set(fileOf(name), content)
                return Effect.void
              }),
            remove: (name) =>
              Effect.suspend(() =>
                files.delete(fileOf(name)) ? Effect.void : Effect.fail(nothing(name)),
              ),
          }
        }),
    }),
  )
  return { files, layer }
}

/** Settings nobody changes: each one is at `chosen`, or at its initial value. */
export const fixedSettings = (chosen: Readonly<Record<string, unknown>> = {}) =>
  Layer.succeed(
    Settings,
    Settings.of({
      of: <S extends SettingsSpec>({ settings }: { readonly settings: S }) => {
        const values = Object.fromEntries(
          Object.entries(settings).map(([name, setting]) => [
            name,
            chosen[name] ?? initialOf(setting),
          ]),
        ) as ValuesOf<S>
        return { get: Effect.succeed(values), changes: Stream.make(values) }
      },
    }),
  )

/** What the core gives the plugin `id`, in memory: no file, and a `fetch` that is the real one. */
export const pluginServices = (id: string) =>
  Layer.mergeAll(
    Layer.succeed(PluginContext, PluginContext.of({ id, projectFolder: "/project" })),
    Layer.succeed(Changes, Changes.of({ publish: Effect.void })),
    Layer.succeed(
      ClaudeFolders,
      ClaudeFolders.of({ mine: "/claude", workspaces: Effect.succeed([]) }),
    ),
    Layer.succeed(Waiting, Waiting.of({ show: () => Effect.void })),
    Layer.succeed(Actions, Actions.of({ provide: () => Effect.void })),
    Layer.succeed(Events, Events.of({ of: () => ({ emit: () => Effect.void }) })),
    Layer.succeed(
      Runner,
      Runner.of({ start: ({ id }) => Effect.fail(Failure.of(`Nothing here runs "${id}".`)) }),
    ),
    Layer.succeed(Documents, memory),
    memoryFiles().layer,
    Layer.succeed(Credentials, memory),
    fixedSettings(),
    Contracts.layer,
    FetchHttpClient.layer,
  )

export { type FakeAnswer, type FakeRequest, fakeService } from "./fakeService.ts"
export { recordAutomation } from "./recordAutomation.ts"
