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

/** The one typed in full, those whose name starts with what is typed, then those that hold it. */
export const commandsFor = (
  commands: ReadonlyArray<ComposerCommand>,
  typed: string,
): ReadonlyArray<ComposerCommand> => {
  const query = typed.toLowerCase()
  const whole = commands.filter((command) => command.name.toLowerCase() === query)
  const starts = commands.filter(
    (command) => !whole.includes(command) && command.name.toLowerCase().startsWith(query),
  )
  const holds = commands.filter(
    (command) =>
      !whole.includes(command) &&
      !starts.includes(command) &&
      command.name.toLowerCase().includes(query),
  )
  return [...whole, ...starts, ...holds]
}

/** The message once `name` is picked: what followed what was typed stays. */
export const withCommand = (value: string, name: string): string =>
  value.replace(/^\/\S*\s?/, `/${name} `)
