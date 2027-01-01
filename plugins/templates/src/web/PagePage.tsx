import type { PageProps } from "@daive/sdk/contracts/ui"
import { descriptorsOf, Found, filledIn, useLoadable, useRun, WorkList } from "@daive/sdk/web"
import {
  Banner,
  Button,
  Card,
  EmptyState,
  Form,
  GroupLabel,
  Page,
  PageHeader,
  PageNotFound,
  RelativeTime,
  SchemaFields,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { PanelsTopLeft, Pencil, Play } from "lucide-react"
import { useMemo, useState } from "react"
import { TemplatesMessages } from "../shared/messages.ts"
import { type ListedPage, NOTHING, PAGES, pageHref } from "../shared/page.ts"
import { client, pagesAtom, shownAtom } from "./client.ts"
import { type Inputs, TemplateView } from "./TemplateView.tsx"
import { usePageParts } from "./usePageParts.ts"

export const PagePage = ({ params }: PageProps) => {
  const t = useT(TemplatesMessages)
  return (
    <Found
      from={useLoadable(pagesAtom)}
      errorTitle={t("pagesUnreadable")}
      find={({ pages }) => pages.find(({ id }) => id === params.id)}
      missing={<NoPage />}
    >
      {(page) => <ShownPage key={page.id} page={page} />}
    </Found>
  )
}

export const NoPage = () => {
  const t = useT(TemplatesMessages)
  return (
    <PageNotFound
      title={t("unknownPage")}
      description={t("pagesHint")}
      back={{ label: t("pages"), href: PAGES }}
    />
  )
}

const ShownPage = ({ page }: { readonly page: ListedPage }) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const { id, name, description, script, form } = page
  const { isRead, template, runnable, named, problems } = usePageParts(page)
  const { value: shown = { ...NOTHING, running: false } } = useLoadable(shownAtom(id))
  const { run, pending } = useRun(client.mutation("StartPage"))
  const [typed, setTyped] = useState<Readonly<Record<string, unknown>>>({})
  const inputs = runnable?.inputs ?? []
  const drawn = useMemo(() => descriptorsOf(inputs, named), [inputs, named])
  const running = shown.running || pending
  const start = (given: Inputs) => {
    if (!running && problems.length === 0) void run({ payload: { id, inputs: given } })
  }
  const submit = () => start(filledIn(inputs, typed, drawn) as Inputs)
  const button = (
    <Button
      variant="primary"
      icon={Play}
      pending={running}
      disabledReason={problems[0] === undefined ? undefined : text(problems[0])}
      onClick={submit}
    >
      {shown.given === null ? t("start") : t("startAgain")}
    </Button>
  )
  const asks = form === "page" && inputs.length > 0
  const data = shown.given?.data ?? null
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("pages"), href: PAGES }]}
          title={name}
          documentTitle={name}
          description={description || undefined}
          actions={
            <>
              <Button icon={Pencil} href={`${pageHref(id)}/edit`}>
                {t("edit")}
              </Button>
              {form === "page" && !asks ? button : null}
            </>
          }
        />
      }
      aside={
        <div className="flex flex-col gap-4">
          <GroupLabel>{t("runs")}</GroupLabel>
          <WorkList of={{ runnable: script }} aria-label={t("runs")} />
        </div>
      }
    >
      <div className="flex min-w-0 flex-col gap-5">
        {isRead && problems.length > 0 ? <Misfits problems={problems} /> : null}
        {asks ? (
          <Card>
            <Form onSubmit={submit} aria-label={t("form")}>
              <SchemaFields
                fields={drawn}
                values={typed}
                onChange={(field, next) => setTyped((all) => ({ ...all, [field]: next }))}
              />
              <div>{button}</div>
            </Form>
          </Card>
        ) : null}
        {running ? (
          <Banner tone="info" actions={<SeeRun href={shown.running ? shown.href : null} />}>
            {t("running")}
          </Banner>
        ) : shown.problem === null ? null : (
          <Banner tone="danger" actions={<SeeRun href={shown.href} />}>
            {t("gaveNothing", { reason: text(shown.problem) })}
          </Banner>
        )}
        {template === undefined ? null : data === null && form === "page" ? (
          running ? null : (
            <EmptyState
              size="section"
              icon={PanelsTopLeft}
              title={t("nothingYet")}
              description={t("nothingYetHint")}
            />
          )
        ) : (
          <TemplateView
            template={template}
            data={data}
            running={running}
            onRun={form === "view" ? start : undefined}
          />
        )}
        {shown.given === null ? null : (
          <p className="text-small text-tertiary">
            <RelativeTime at={shown.given.at} />
          </p>
        )}
      </div>
    </Page>
  )
}

const SeeRun = ({ href }: { readonly href: string | null }) => {
  const t = useT(TemplatesMessages)
  return href === null ? null : (
    <Button size="sm" href={href}>
      {t("seeRun")}
    </Button>
  )
}

/** Why the template and the script do not go together. */
export const Misfits = ({
  problems,
}: {
  readonly problems: ReturnType<typeof usePageParts>["problems"]
}) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  return (
    <Banner tone="warning">
      {t("fitsNot")}
      <ul className="mt-1 list-disc pl-5">
        {problems.map((problem) => (
          <li key={text(problem)}>{text(problem)}</li>
        ))}
      </ul>
    </Banner>
  )
}
