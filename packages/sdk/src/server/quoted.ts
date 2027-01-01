/**
 * What someone wrote, as Claude is told it: behind a mark on each line, no line of it passes for what
 * Daive says, such as the name of another person.
 */
export const quoted = (text: string) =>
  text
    .split(/\r\n|[\n\r\u2028\u2029]/)
    .map((line) => `> ${line}`.trimEnd())
    .join("\n")
