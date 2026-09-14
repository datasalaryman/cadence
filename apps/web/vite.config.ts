import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url))

const config = defineConfig({
  envDir: repositoryRoot,
  resolve: { tsconfigPaths: true },
  plugins: [
    devtools(),
    nitro({
      rootDir: repositoryRoot,
      publicAssets: [
        { dir: fileURLToPath(new URL('./public', import.meta.url)), maxAge: 0 },
      ],
      compatibilityDate: '2026-08-31',
      vercel: {
        functions: {
          runtime: 'bun1.x',
        },
      },
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})

export default config
