import { rankOptions } from "../primitives/comboboxOptions.ts"

/** What a message may start with: `/review`. */
export interface ComposerCommand {
  readonly name: string
  readonly description?: string | undefined
  /** What it takes after its name: "[branch]". */
  readonly hint?: string | undefined
}

/** The command being typed, without its `/`; `null` once it is followed by words. */
export const commandTyped = (value: string, caret: number): string | null =>
  /^\/(\S*)$/.exec(value.slice(0, caret))?.[1] ?? null

/** Those that go with what is typed, the closest first. */
export const commandsFor = (
  commands: ReadonlyArray<ComposerCommand>,
  typed: string,
): ReadonlyArray<ComposerCommand> =>
  rankOptions(
    commands.map((command) => ({ label: command.name, command })),
    typed,
  ).map(({ option }) => option.command)

/** The message once `name` is picked: what followed what was typed stays. */
export const withCommand = (value: string, name: string): string =>
  value.replace(/^\/\S*[ \t]?/, `/${name} `)
