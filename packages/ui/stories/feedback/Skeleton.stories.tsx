import preview from "../../.storybook/preview.tsx"
import {
  Card,
  ListSkeleton,
  Skeleton,
  SkeletonHeader,
  SkeletonRow,
  SkeletonText,
} from "../../src/index.ts"

const meta = preview.meta({
  title: "Feedback/Skeleton",
  component: Skeleton,
  subcomponents: { SkeletonRow, SkeletonText, SkeletonHeader, ListSkeleton },
  args: { className: "h-8 w-64" },
})

/** The place of what is coming, in its shape; the light crosses it. */
export const Block = meta.story({})
export const Text = meta.story({ render: () => <SkeletonText lines={3} /> })
export const Rows = meta.story({
  render: () => (
    <Card padding="none">
      <SkeletonRow />
      <SkeletonRow meta />
      <SkeletonRow />
    </Card>
  ),
})
export const WholeList = meta.story({
  render: () => (
    <div className="flex flex-col gap-4">
      <SkeletonHeader />
      <ListSkeleton rows={4} />
    </div>
  ),
})
