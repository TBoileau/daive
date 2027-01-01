import type { CodeLanguage } from "@daive/ui"

const LANGUAGES: Readonly<Record<string, CodeLanguage>> = {
  ...{ sh: "sh", bash: "sh", zsh: "sh", py: "python", json: "json" },
  ...{ ts: "ts", mts: "ts", tsx: "ts", js: "ts", mjs: "ts", cjs: "ts", jsx: "ts" },
}

/** The language a file is edited in; `null` for plain text, Markdown included. */
export const languageOf = (path: string) =>
  LANGUAGES[/\.(\w+)$/.exec(path)?.[1]?.toLowerCase() ?? ""] ?? null
