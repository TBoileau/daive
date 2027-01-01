/** Written by `src/server/web.ts`. */
declare module "virtual:daive/plugins" {
  import type { WebPlugin } from "@daive/sdk/web"

  const plugins: ReadonlyArray<{
    readonly id: string
    readonly runs: boolean
    readonly load: () => Promise<{ readonly default: WebPlugin }>
  }>
  export default plugins
}
