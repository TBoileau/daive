/**
 * The contracts of the interface (`@daive/sdk/contracts/ui`): what the core, a plugin or a
 * connector declares to the shell, as data and types. The components are `@daive/ui`.
 */
export type { SetupProps, UiContribution } from "./contribution.ts"
export {
  type ButtonColorName,
  ButtonDisplay,
  ButtonLook,
  type IconComponent,
  type KindLook,
  type LucideIcon,
  type Size,
  type StageLook,
  type Tint,
  type Tone,
} from "./look.ts"
export {
  FALLBACK_CATEGORY,
  NAV_CATEGORIES,
  type NavAction,
  type NavBadge,
  NavCategory,
  type NavigationEntry,
  type NavigationSection,
} from "./navigation.ts"
export {
  describesPage,
  PAGE_CONTEXT_LIST_MAX,
  PAGE_CONTEXT_TEXT_MAX,
  PAGE_CONTEXT_VERSION,
  PageContext,
  PageContextField,
  PageContextPart,
  PageContextValue,
  pageField,
} from "./PageContext.ts"
export type { PageContract, PageLayout, PageProps } from "./pages.ts"
export type { PaletteItem, PaletteProvider } from "./palette.ts"
export { classified, Sensitivity, sensitivityOf, UNCLASSIFIED } from "./Sensitivity.ts"
export type { HeldKey, ShortcutSpec } from "./shortcuts.ts"
export type { TemplateComponent, TemplateGiven, TemplateProps } from "./templates.ts"
