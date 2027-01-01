import { FormActionBar, useWizard, Wizard, type WizardStep } from "@daive/ui"
import type { ReactNode } from "react"

export type { WizardSection, WizardStep } from "@daive/ui"

export interface GuidedFormProps<Id extends string> {
  /** The last one sums up the others. */
  readonly steps: readonly [WizardStep<Id>, ...ReadonlyArray<WizardStep<Id>>]
  readonly isNew: boolean
  readonly dirty: boolean
  readonly pending: boolean
  /** Why it cannot be saved yet. */
  readonly disabledReason?: string | undefined
  /** "Create it" */
  readonly createLabel?: string
  /** The list it is in. */
  readonly closeHref: string
  readonly onSave: () => void
  readonly onDiscard: () => void
  /** What it will do, beside the steps. */
  readonly aside?: ReactNode
}

/** Writes something step by step: one of its parts at a time, then all of it at a glance. */
export const GuidedForm = <Id extends string>({
  steps,
  isNew,
  createLabel,
  aside,
  ...bar
}: GuidedFormProps<Id>) => {
  const [first, ...others] = steps
  const { current, onStep } = useWizard<Id>([first.id, ...others.map(({ id }) => id)], null)
  return (
    <Wizard
      steps={steps}
      current={current}
      onStep={onStep}
      intent={isNew ? "create" : "edit"}
      responsive="container"
      aside={aside}
      footer={({ previous, next, acts }) => (
        <FormActionBar
          {...bar}
          persistent
          width="full"
          saveLabel={isNew ? createLabel : undefined}
          previous={previous}
          next={next}
          showSave={acts}
        />
      )}
    />
  )
}
