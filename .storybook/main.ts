import type { StorybookConfig } from '@storybook/react-vite'
import { readFileSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { createRequire } from 'node:module'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// Shared .env parser (CJS) — see scripts/parse-env.cjs for implementation
const parseEnvContent: (content: string) => Record<string, string> = createRequire(import.meta.url)(
  '../scripts/parse-env.cjs',
)

/**
 * Load .env file and return key-value pairs.
 * We need this because Vite only auto-loads VITE_* prefixed vars,
 * but our .env uses provider-specific names (OPENAI_API_KEY, etc.).
 */
function loadEnvFile(): Record<string, string> {
  const envPath = join(__dirname, '..', '.env')
  if (!existsSync(envPath)) return {}
  return parseEnvContent(readFileSync(envPath, 'utf-8'))
}

// Provider proxy definitions — maps local path prefix to upstream origin
const PROVIDER_PROXIES: Record<
  string,
  { target: string; pathRewrite: string; envKey: string; flag: string }
> = {
  '/proxy/venice': {
    target: 'https://api.venice.ai',
    pathRewrite: '/api/v1',
    envKey: 'VENICE_API_KEY',
    flag: 'STORYBOOK_HAS_VENICE_KEY',
  },
  '/proxy/openrouter': {
    target: 'https://openrouter.ai',
    pathRewrite: '/api/v1',
    envKey: 'OPENROUTER_API_KEY',
    flag: 'STORYBOOK_HAS_OPENROUTER_KEY',
  },
  '/proxy/together': {
    target: 'https://api.together.xyz',
    pathRewrite: '/v1',
    envKey: 'TOGETHER_API_KEY',
    flag: 'STORYBOOK_HAS_TOGETHER_KEY',
  },
  '/proxy/openai': {
    target: 'https://api.openai.com',
    pathRewrite: '/v1',
    envKey: 'OPENAI_API_KEY',
    flag: 'STORYBOOK_HAS_OPENAI_KEY',
  },
  '/proxy/mistral': {
    target: 'https://api.mistral.ai',
    pathRewrite: '/v1',
    envKey: 'MISTRAL_API_KEY',
    flag: 'STORYBOOK_HAS_MISTRAL_KEY',
  },
  '/proxy/groq': {
    target: 'https://api.groq.com',
    pathRewrite: '/openai/v1',
    envKey: 'GROQ_API_KEY',
    flag: 'STORYBOOK_HAS_GROQ_KEY',
  },
  '/proxy/nvidia': {
    target: 'https://integrate.api.nvidia.com',
    pathRewrite: '/v1',
    envKey: 'NVIDIA_API_KEY',
    flag: 'STORYBOOK_HAS_NVIDIA_KEY',
  },
  '/proxy/cerebras': {
    target: 'https://api.cerebras.ai',
    pathRewrite: '/v1',
    envKey: 'CEREBRAS_API_KEY',
    flag: 'STORYBOOK_HAS_CEREBRAS_KEY',
  },
  '/proxy/deepseek': {
    target: 'https://api.deepseek.com',
    pathRewrite: '/v1',
    envKey: 'DEEPSEEK_API_KEY',
    flag: 'STORYBOOK_HAS_DEEPSEEK_KEY',
  },
  '/proxy/google': {
    target: 'https://generativelanguage.googleapis.com',
    pathRewrite: '/v1beta/openai',
    envKey: 'GOOGLE_AI_API_KEY',
    flag: 'STORYBOOK_HAS_GOOGLE_KEY',
  },
  '/proxy/sambanova': {
    target: 'https://api.sambanova.ai',
    pathRewrite: '/v1',
    envKey: 'SAMBANOVA_API_KEY',
    flag: 'STORYBOOK_HAS_SAMBANOVA_KEY',
  },
  '/proxy/helicone': {
    target: 'https://ai-gateway.helicone.ai',
    pathRewrite: '/v1',
    envKey: 'HELICONE_API_KEY',
    flag: 'STORYBOOK_HAS_HELICONE_KEY',
  },
  '/proxy/vercel': {
    target: 'https://ai-gateway.vercel.sh',
    pathRewrite: '/v1',
    envKey: 'VERCEL_API_KEY',
    flag: 'STORYBOOK_HAS_VERCEL_KEY',
  },
}

const config: StorybookConfig = {
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
  addons: [
    '@chromatic-com/storybook',
    '@storybook/addon-vitest',
    '@storybook/addon-a11y',
    '@storybook/addon-docs',
    '@storybook/addon-onboarding',
  ],
  framework: '@storybook/react-vite',

  async viteFinal(config) {
    const envVars = loadEnvFile()

    // Set up Vite dev server proxies to bypass CORS
    config.server = config.server || {}
    config.server.proxy = config.server.proxy || {}

    // Keys stay server-side: the proxy injects `Authorization` and only
    // boolean `STORYBOOK_HAS_<PROVIDER>_KEY` flags are exposed to the browser.
    config.define = config.define || {}

    for (const [prefix, { target, pathRewrite, envKey, flag }] of Object.entries(
      PROVIDER_PROXIES,
    )) {
      const key = envVars[envKey] || ''
      config.define[`import.meta.env.${flag}`] = JSON.stringify(Boolean(key))
      config.server.proxy[prefix] = {
        target,
        changeOrigin: true,
        rewrite: (path: string) => path.replace(prefix, pathRewrite),
        secure: true,
        ...(key ? { headers: { Authorization: `Bearer ${key}` } } : {}),
      }
    }

    return config
  },
}
export default config
