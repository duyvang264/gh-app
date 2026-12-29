import type { StorybookConfig } from "@storybook/react-vite";
export default {
  framework: "@storybook/react-vite",
  stories: ["../src/**/*.stories.tsx"],
  addons: [
    "@storybook/addon-a11y",
    "@storybook/addon-vitest",
    ...(process.env.GH_STORYBOOK_MCP === "1" ? ["@storybook/addon-mcp"] : []),
  ],
} satisfies StorybookConfig;
