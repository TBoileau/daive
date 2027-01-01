import type { ReactNode } from "react"
import type { TemplatePlace } from "../../plugin/index.ts"

/**
 * What a template shows, and what is said of it: side by side where it is a wide page, as `Page`
 * does, one under the other in a frame.
 */
export const Beside = ({
  place,
  aside,
  children,
}: {
  /** Where the template is: on a page, what sticks stays under its header. */
  readonly place: TemplatePlace
  readonly aside: ReactNode
  readonly children: ReactNode
}) => (
  <div className="flex flex-col gap-8 @[1000px]:flex-row @[1000px]:items-start">
    <div className="flex min-w-0 flex-1 flex-col gap-8">{children}</div>
    <aside
      className={`flex w-full shrink-0 flex-col gap-6 @[1000px]:sticky @[1000px]:w-[320px] @[1200px]:w-[340px] ${place === "page" ? "@[1000px]:top-24" : "@[1000px]:top-0"}`}
    >
      {aside}
    </aside>
  </div>
)
