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
        'Creates a template (`id` and `was` null) or replaces one over its version `was`. Gives its id, and a problem when it is saved but cannot be shown. With a `catalog` it is filled by the stores of Daive and placed in spaces, at home and in sessions, as `templates.<id>`; `fields` and `example` are then left empty. Without one (null) a script fills it, on a page. In `catalog`: `inputs` are what it asks for, which a space fills by itself (a `value` such as a milestone, a `view`) or asks me; with `once: true` one answer serves the whole space, as for a `reference` to my linear-user; `reads` are the items it shows, by name, each with a `store`, and a `view`, `conditions`, an `id` or a read before it that it is `tiedTo`, where "{{ input }}" is put in a value; `actions` are the ids of what its buttons do, such as issues.comment; `insteadOf` is the template it takes the place of: write again the inputs of that one, under the same names and kinds, and ask for nothing more that it cannot do without. Never write in it what a space says: another space has another milestone. Its data is { inputs, totals, and a list for each read }, each item { id, key, title, href, over, values, words }: `values` to compare, where a choice is a list, `words` to read. A `view` is a component of React exported by default (`import type { Props } from "daive:template"`). Filled by stores it gets { data, running, done, act }: act(action, input) on a click asks the person, then does it, and `done` counts those that were done. Filled by a script it gets { data, running, run }: data is null until the script of its page gives it, run(inputs) starts that script on a click. It imports React alone, reaches no network, links to pages of Daive alone (`/issues`), and takes its colors from CSS variables: --daive-text-primary, --daive-text-secondary, --daive-raised, --daive-border, --daive-primary, --daive-success, --daive-danger. A `text` is Markdown with {{ field }}, and {{#list}} … {{/list}} around what is written for each item.',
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
        "Creates a page that a script fills (`id` and `was` null) or replaces one over its version `was`. `script` is the kind and the id of something that runs, `form` says who asks for its inputs: `page`, fields drawn by Daive, or `view`, the template itself. Gives its id, and what the script does not give that the template needs: such a page cannot start.",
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
