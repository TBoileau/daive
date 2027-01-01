import { defineMain } from "@storybook/react-vite/node"
import tailwindcss from "@tailwindcss/vite"

export default defineMain({
  framework: "@storybook/react-vite",
  stories: ["../stories/**/*.mdx", "../stories/**/*.stories.tsx"],
  addons: [
    "@storybook/addon-docs",
    "@storybook/addon-a11y",
    "@storybook/addon-themes",
    "@storybook/addon-vitest",
  ],
  core: { disableTelemetry: true },
  features: {
    experimentalTestSyntax: true,
    experimentalSearchDocsHeadings: true,
    sidebarOnboardingChecklist: false,
    menuOnboardingChecklist: false,
  },
  tags: {
    // Composed screens: what the pieces give together, not one component's reference.
    pattern: {},
    // Drawn for this kit; the others come from Daive 0.3.
    new: {},
  },
  viteFinal: (config) => ({ ...config, plugins: [...(config.plugins ?? []), tailwindcss()] }),
})
