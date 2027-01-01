import { Banner } from "@daive/ui"
import { useText } from "@daive/ui/i18n/react"
import type { FileProblems as Problems } from "../plugin/index.ts"

/** The files of the project that could not be read: they are left out of the page. */
export const FileProblems = ({ problems }: { readonly problems: Problems }) => {
  const text = useText()
  return problems.map(({ file, problem }) => {
    const reason = text(problem)
    return (
      <Banner key={file} tone="danger">
        {reason.startsWith(file) ? reason : `${file}: ${reason}`}
      </Banner>
    )
  })
}
