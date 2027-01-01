import type { Text } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import type { PluginRequest, StartedPlugin } from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { sentenceOf } from "../../shared/tools.ts"
import { describe, readInput } from "../automations/AutomationHub.ts"
import type { ToolOffer } from "../claude/actionServer.ts"

const SHOW = "daive.show"
const nameOf = (plugin: string, request: string) => `daive.${plugin}.${request}`

/** One thing Dave does in the interface, in my name. */
interface DaveTool {
  /** It changes something. */
  readonly asks: boolean
  readonly about: Text
  /** The action it does the same as: what I never allow of it holds here. */
  readonly action: string | null
  readonly read: (given: unknown) => Effect.Effect<unknown, Failure>
  readonly make: (input: unknown) => Effect.Effect<unknown, Failure>
}

export interface DaveTools {
  readonly offers: ReadonlyArray<ToolOffer>
  /** `show`: opens a page in front of me. */
  readonly find: (id: string, show: (href: string) => Effect.Effect<void>) => DaveTool | undefined
}

const Shown = Schema.Struct({ href: Schema.String })

/** All the pages of the plugins may ask, for Dave. */
export const daveTools = (
  plugins: ReadonlyArray<{
    readonly id: string
    readonly started: StartedPlugin
  }>,
): DaveTools => {
  const requests = new Map<string, PluginRequest>(
    plugins.flatMap(({ id, started }) =>
      started.requests.map((request) => [nameOf(id, request.name), request] as const),
    ),
  )
  return {
    offers: [
      {
        id: SHOW,
        always: true,
        help: "Opens a page of Daive in front of the person, by its address: /issues, /automations/hooks/triage.",
        input: {
          type: "object",
          properties: { href: { type: "string" } },
          required: ["href"],
        },
      },
      ...[...requests].map(([id, { name, about, input }]): ToolOffer => {
        return {
          id,
          help: about.help ?? `${name}, as the interface does it.`,
          input: describe(input),
        }
      }),
    ],
    find: (id, show) => {
      if (id === SHOW) {
        return {
          ...{ asks: false, action: null },
          about: SessionsMessages.text("usesTool", { tool: id }),
          read: readInput(id, Shown),
          make: (input) =>
            Effect.suspend(() => {
              const { href } = input as typeof Shown.Type
              // Only a page of Daive: an address of elsewhere is a link I click.
              return /^\/(?![/\\])/.test(href)
                ? show(href)
                : Effect.fail(Failure.of("It is not the address of a page of Daive."))
            }),
        }
      }
      const request = requests.get(id)
      if (request === undefined) return undefined
      const { name, about, input, make } = request
      return {
        asks: about.access === "write",
        action: about.does === null ? null : `${id.split(".")[1]}.${about.does}`,
        about: { literal: sentenceOf(name) },
        read: readInput(id, input),
        make,
      }
    },
  }
}
