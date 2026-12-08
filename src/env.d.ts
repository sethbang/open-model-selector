/**
 * Ambient declaration for process.env.NODE_ENV.
 *
 * All major bundlers (Vite, webpack, esbuild, Rollup, etc.) replace
 * `process.env.NODE_ENV` at build time. This declaration provides type
 * safety without pulling in the full @types/node surface, which is
 * inappropriate for a browser-only library.
 */
declare const process: {
  env: {
    NODE_ENV: string
  }
}

/**
 * Vite import.meta.env declarations.
 *
 * Storybook defines boolean STORYBOOK_HAS_*_KEY flags via Vite's `define` config (never the keys)
 * (see .storybook/main.ts). These are only available in Storybook context.
 */
interface ImportMetaEnv {
  readonly STORYBOOK_HAS_VENICE_KEY: boolean
  readonly STORYBOOK_HAS_OPENROUTER_KEY: boolean
  readonly STORYBOOK_HAS_TOGETHER_KEY: boolean
  readonly STORYBOOK_HAS_OPENAI_KEY: boolean
  readonly STORYBOOK_HAS_MISTRAL_KEY: boolean
  readonly STORYBOOK_HAS_GROQ_KEY: boolean
  readonly STORYBOOK_HAS_NVIDIA_KEY: boolean
  readonly STORYBOOK_HAS_CEREBRAS_KEY: boolean
  readonly STORYBOOK_HAS_DEEPSEEK_KEY: boolean
  readonly STORYBOOK_HAS_GOOGLE_KEY: boolean
  readonly STORYBOOK_HAS_SAMBANOVA_KEY: boolean
  readonly STORYBOOK_HAS_HELICONE_KEY: boolean
  readonly STORYBOOK_HAS_VERCEL_KEY: boolean
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
