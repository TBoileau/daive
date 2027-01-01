import { Avatar, Button, Card, EmptyState, Form, RelativeTime, Section, Textarea } from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT } from "@daive/ui/i18n/react"
import { MessageSquare } from "lucide-react"
import type { ReactNode } from "react"
import { SdkMessages } from "./messages.ts"

export interface CommentsProps {
  /** `null` when they could not be read: one may still be written. */
  readonly comments: ReadonlyArray<{
    readonly id: string
    readonly author: string
    /** Markdown. */
    readonly body: string
    readonly at: number
    /** What it is about, beside its author: a file and a line. */
    readonly about?: ReactNode
  }> | null
  /** What is being written, kept by the page: it stays when this is hidden for a while. */
  readonly draft: string
  readonly onDraft: (draft: string) => void
  readonly pending: boolean
  /** Resolves to whether it was sent: the text stays when it was not. */
  readonly onSend: (body: string) => Promise<boolean>
}

/** What people said of something, and a field to answer. */
export const Comments = ({ comments, draft, onDraft, pending, onSend }: CommentsProps) => {
  const t = useT(SdkMessages)
  const send = async () => {
    if (draft.trim() !== "" && (await onSend(draft))) onDraft("")
  }
  return (
    <Section title={t("comments")} count={comments?.length}>
      <div className="flex flex-col gap-3">
        {comments?.length === 0 ? (
          <EmptyState size="inline" icon={MessageSquare} description={t("noComment")} />
        ) : (
          comments?.map(({ id, author, body: said, at, about }) => (
            <Card key={id}>
              <div className="mb-2 flex flex-wrap items-center gap-2 text-small text-secondary">
                <Avatar size="sm" name={author} labelled={false} />
                <span className="font-medium text-primary">{author}</span>
                <RelativeTime at={at} />
                {about}
              </div>
              <Markdown source={said} />
            </Card>
          ))
        )}
        <Form onSubmit={send} width="full" aria-label={t("commentPlaceholder")}>
          <Textarea
            aria-label={t("commentPlaceholder")}
            placeholder={t("commentPlaceholder")}
            autosize={{ minRows: 3, maxRows: 12 }}
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
          />
          <div className="flex justify-end">
            <Button type="submit" pending={pending} disabled={draft.trim() === ""}>
              {t("comment")}
            </Button>
          </div>
        </Form>
      </div>
    </Section>
  )
}
