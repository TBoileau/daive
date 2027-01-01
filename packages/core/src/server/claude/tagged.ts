import { Option, Schema } from "effect"
import { Told } from "../../shared/sessions.ts"

/**
 * What others wrote, between tags Claude is told of. What closes a tag in it does not: it would
 * read on as what Daive says.
 */
export const tagged = (name: string, content: string) =>
  `<${name}>\n${content.replaceAll("</", "<\\/")}\n</${name}>`

const TOLD = "daive-told"
const ToldText = Schema.fromJsonString(Told)
const WHOLE = new RegExp(`^<${TOLD}>\\n([\\s\\S]*)\\n</${TOLD}>$`)

/** What is said in a session without the person, as Claude reads it. */
export const toldAs = (told: Told) => tagged(TOLD, Schema.encodeSync(ToldText)(told))

/** What `toldAs` wrote, when a message is nothing else. */
export const toldIn = (text: string): Told | null => {
  const [, written] = WHOLE.exec(text.trim()) ?? []
  return written === undefined
    ? null
    : Option.getOrNull(Schema.decodeUnknownOption(ToldText)(written))
}
