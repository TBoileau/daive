import { createHash } from "node:crypto"

/**
 * What is allowed in the document of a view. Its code is someone else's: it is given no address at
 * all, and `default-src` holds for what is not named. The scripts are named one by one: a frame the
 * view would open inside itself has a new `window`, with all that the runtime takes away, and no
 * script can run there.
 */
const policyOf = (scripts: ReadonlyArray<string>) =>
  [
    "default-src 'none'",
    `script-src ${scripts.map((script) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`).join(" ")}`,
    "style-src 'unsafe-inline'",
    "img-src data: blob:",
    "font-src data:",
    "connect-src 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ")

const headOf = (policy: string) =>
  `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta http-equiv="x-dns-prefetch-control" content="off"><meta name="referrer" content="no-referrer">`

/** What plain elements look like, in the colors of the app: a view writes its own over it. */
const STYLE = `
html,body{margin:0;background:transparent}
body{font:14px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--daive-text-primary)}
#root{display:flow-root;padding:1px}
*{box-sizing:border-box}
h1,h2,h3{margin:0 0 .5em;line-height:1.3;font-weight:600}
h1{font-size:20px}h2{font-size:16px}h3{font-size:14px}
p,ul,ol,table,form{margin:0 0 1em}
#root>:last-child{margin-bottom:0}
a{color:var(--daive-link)}
code,pre{font:12.5px/1.5 ui-monospace,Menlo,monospace}
table{width:100%;border-collapse:collapse}
th,td{padding:8px 12px 8px 0;text-align:left;border-bottom:1px solid var(--daive-border-subtle)}
th{font-weight:500;color:var(--daive-text-secondary)}
label{display:block;margin-bottom:4px;font-weight:500}
input,select,textarea,button{font:inherit;color:inherit}
input:not([type=checkbox],[type=radio],[type=range]),select,textarea{height:32px;padding:0 10px;border:1px solid var(--daive-field-line);border-radius:6px;background:var(--daive-field)}
textarea{height:auto;padding:8px 10px}
button{height:32px;padding:0 12px;border:1px solid transparent;border-radius:6px;background:var(--daive-primary);color:var(--daive-primary-fg);font-weight:500;cursor:pointer}
button:hover{background:var(--daive-primary-hover)}
button[type=button]{border-color:var(--daive-border);background:var(--daive-raised);color:inherit}
button:disabled{opacity:.5;cursor:default}
:focus-visible{outline:2px solid var(--daive-focus);outline-offset:1px}
.daive-failed{margin:0;padding:10px 12px;border-radius:8px;white-space:pre-wrap;background:var(--daive-danger-soft);color:var(--daive-danger)}
`

/** Nothing in a script ends its element. */
const inScript = (code: string) => code.replace(/<(?=\/script|!--)/gi, "\\x3c")

const inAttribute = (html: string) =>
  html.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")

/**
 * Stands between the page and the view, and says whether I clicked in the view: a click there counts
 * for the frames around it, and one in the page does not count here. The view has no hand on this.
 */
const RELAY = `addEventListener("message",function(event){
  if(event.source!==parent||!event.data||event.data.type!=="connect")return
  var page=event.ports[0],view=new MessageChannel()
  page.onmessage=function(said){view.port1.postMessage(said.data)}
  view.port1.onmessage=function(said){page.postMessage(Object.assign({},said.data,{clicked:navigator.userActivation.isActive}))}
  document.querySelector("iframe").contentWindow.postMessage({type:"connect"},"*",[view.port2])
})`

/**
 * The document of a view. Two frames, one in the other: the inner one runs its code, and the outer
 * one holds what a document cannot hold for itself, `frame-src`, which keeps the inner one from
 * going to an address with what it shows.
 */
export const documentOf = (runtime: string, view: string) => {
  const scripts = [runtime, `daiveView.show(function(require,exports){${view}\n})`].map(inScript)
  // The inner one is held to the policy of the outer one too: it is the same for both.
  const head = headOf(policyOf([...scripts, RELAY]))
  const inner = `<!doctype html><html lang="en"><head>${head}<style>${STYLE}</style></head><body><div id="root"></div>${scripts.map((script) => `<script>${script}</script>`).join("")}</body></html>`
  return `<!doctype html><html lang="en"><head>${head}<style>html,body{margin:0;height:100%;overflow:hidden}iframe{display:block;width:100%;height:100%;border:0}</style></head><body><iframe title="View" sandbox="allow-scripts" referrerpolicy="no-referrer" srcdoc="${inAttribute(inner)}"></iframe><script>${RELAY}</script></body></html>`
}
