/** A text, or its start when it is longer than `most`. */
export const cut = (text: string, most: number) =>
  text.length > most ? `${text.slice(0, most)}…` : text
