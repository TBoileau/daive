import addonA11y from "@storybook/addon-a11y"
import addonDocs from "@storybook/addon-docs"
import addonThemes, { withThemeByDataAttribute } from "@storybook/addon-themes"
import addonVitest from "@storybook/addon-vitest"
import { definePreview } from "@storybook/react-vite"
import { configure } from "storybook/test"
import { CatalogRegistry } from "../src/i18n/index.ts"
import { I18nProvider } from "../src/i18n/react.tsx"
import { clearToasts, componentsCatalogs, TooltipProvider } from "../src/index.ts"
import { DocsPage } from "./DocsPage.tsx"
import "./preview.css"

// Several browsers at once share the computer: what fades or loads may take its time.
configure({ asyncUtilTimeout: 5000 })

const registry = new CatalogRegistry()
for (const catalog of componentsCatalogs) registry.register(catalog)

export default definePreview({
  addons: [addonDocs(), addonA11y(), addonThemes(), addonVitest()],
  tags: ["autodocs"],
  parameters: {
    layout: "padded",
    // A violation of WCAG AA fails the story's test, as a failed assertion does.
    a11y: { test: "error" },
    controls: { expanded: true, sort: "requiredFirst" },
    docs: { page: DocsPage, toc: true },
    backgrounds: {
      options: {
        canvas: { name: "Canvas", value: "var(--daive-canvas)" },
        surface: { name: "Surface", value: "var(--daive-surface)" },
        sunken: { name: "Sunken", value: "var(--daive-sunken)" },
      },
    },
    viewport: {
      options: {
        phone: { name: "Phone", styles: { width: "375px", height: "812px" } },
        panel: { name: "Side panel", styles: { width: "440px", height: "900px" } },
        tablet: { name: "Tablet", styles: { width: "834px", height: "1112px" } },
        laptop: { name: "Laptop", styles: { width: "1280px", height: "800px" } },
        desktop: { name: "Desktop", styles: { width: "1680px", height: "1000px" } },
      },
    },
    options: {
      storySort: {
        order: [
          "Start here",
          "Foundations",
          "Actions",
          "Inputs",
          "Forms",
          "Data display",
          "Feedback",
          "Overlays",
          "Navigation",
          "Layout",
          "Content",
          "Conversation",
          "Charts",
          "Canvas",
          "Effects",
          "Patterns",
        ],
      },
    },
  },
  initialGlobals: { backgrounds: { value: "surface" } },
  decorators: [
    (Story) => (
      <I18nProvider language="en" registry={registry}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </I18nProvider>
    ),
    withThemeByDataAttribute({
      themes: { light: "light", dark: "dark" },
      defaultTheme: "light",
      attributeName: "data-theme",
    }),
  ],
  // What one story leaves behind (a fold, a width, a toast) never reaches the next one.
  beforeEach: ({ globals }) => {
    // The decorator sets it only once the story has played: what a test opens must have its theme.
    document.documentElement.dataset.theme = globals.theme === "dark" ? "dark" : "light"
    localStorage.clear()
    return () => clearToasts()
  },
})
