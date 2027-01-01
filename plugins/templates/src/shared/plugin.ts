import { Text } from "@daive/sdk/i18n"
import {
  definePlugin,
  Failure,
  FileProblems,
  personal,
  reads,
  WasVersion,
  writes,
} from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { TemplatesMessages } from "./messages.ts"
import { ListedPage, Page, Shown } from "./page.ts"
import { ListedTemplate, Template } from "./template.ts"

const byId = { id: Schema.String }
const saved = { id: Schema.NullOr(Schema.String), was: WasVersion }

export const templates = definePlugin("templates", {
  name: TemplatesMessages.text("templates"),
  description: TemplatesMessages.text("description"),
  rpcs: RpcGroup.make(
    Rpc.make("ListTemplates", {
      success: Schema.Struct({ templates: Schema.Array(ListedTemplate), problems: FileProblems }),
    }).pipe(reads("Every template of the project, with its source, and the files that are wrong.")),
    Rpc.make("SaveTemplate", {
      payload: { ...saved, template: Template },
      success: Schema.Struct({
        id: Schema.String,
        /** It is saved, and cannot be shown. */
        problem: Schema.NullOr(Text),
      }),
      error: Failure,
    }).pipe(
      writes(
        'Creates a template (`id` and `was` null) or replaces one over its version `was`. Gives its id, and a problem when it is saved but cannot be shown. A `view` is a component of React exported by default, which gets { data, running, run } (`import type { Props } from "daive:template"`): data is null until the script of its page gives it, run(inputs) starts that script on a click. It imports React alone, reaches no network, links to pages of Daive alone (`/issues`), and takes its colors from CSS variables: --daive-text-primary, --daive-text-secondary, --daive-raised, --daive-border, --daive-primary, --daive-success, --daive-danger. A `text` is Markdown with {{ field }}, and {{#list}} … {{/list}} around what is written for each item.',
      ),
    ),
    Rpc.make("RemoveTemplate", { payload: byId, error: Failure }).pipe(
      writes("Removes a template that no page uses."),
    ),
    /** The document that shows a view, its code compiled: for a frame apart from the page. */
    Rpc.make("DrawView", {
      payload: { source: Schema.String },
      success: Schema.Struct({ html: Schema.NullOr(Schema.String), problem: Schema.NullOr(Text) }),
    }).pipe(personal()),
    /** The types of React, for the editor. */
    Rpc.make("ReadReactTypes", {
      success: Schema.Array(
        Schema.Struct({ specifier: Schema.String, path: Schema.String, content: Schema.String }),
      ),
      error: Failure,
    }).pipe(personal()),
    Rpc.make("ListPages", {
      success: Schema.Struct({ pages: Schema.Array(ListedPage), problems: FileProblems }),
    }).pipe(
      reads("Every page of the project: the template it shows and the script that fills it."),
    ),
    Rpc.make("SavePage", {
      payload: { ...saved, page: Page },
      success: Schema.Struct({
        id: Schema.String,
        /** What its template needs and its script does not give. */
        missing: Schema.Array(Text),
      }),
      error: Failure,
    }).pipe(
      writes(
        "Creates a page (`id` and `was` null) or replaces one over its version `was`. `script` is the kind and the id of something that runs, `form` says who asks for its inputs: `page`, fields drawn by Daive, or `view`, the template itself. Gives its id, and what the script does not give that the template needs: such a page cannot start.",
      ),
    ),
    Rpc.make("RemovePage", { payload: byId, error: Failure }).pipe(writes("Removes a page.")),
    Rpc.make("ReadPage", {
      payload: byId,
      success: Schema.Struct({ ...Shown.fields, running: Schema.Boolean }),
    }).pipe(reads("What the script of a page gave last, and whether it runs now.")),
    Rpc.make("StartPage", {
      payload: { ...byId, inputs: Schema.Record(Schema.String, Schema.Json) },
      success: Schema.Struct({ href: Schema.String }),
      error: Failure,
    }).pipe(
      writes("Starts the script of a page, and gives the address of its run without waiting."),
    ),
  ),
})
