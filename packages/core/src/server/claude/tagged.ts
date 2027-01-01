/**
 * What others wrote, between tags Claude is told of. What closes a tag in it does not: it would
 * read on as what Daive says.
 */
export const tagged = (name: string, content: string) =>
  `<${name}>\n${content.replaceAll("</", "<\\/")}\n</${name}>`
