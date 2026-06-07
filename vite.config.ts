import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

// cajupdf ships two entry points: a library (`index`) and a CLI binary (`cli`).
// Neither bundles its deps — this is a Node tool, so Node builtins and runtime
// deps stay external and are resolved at runtime.
export default defineConfig({
  build: {
    target: 'node22',
    outDir: 'dist',
    lib: {
      entry: {
        index: 'src/index.ts',
        cli: 'src/cli.ts',
      },
      formats: ['es'],
    },
    rollupOptions: {
      external: [/^node:/, 'unpdf', 'chalk'],
      output: {
        entryFileNames: '[name].js',
      },
    },
  },
  plugins: [
    dts({ include: ['src'], rollupTypes: false }),
    {
      // Vite/Rollup may strip the leading shebang as a comment; re-assert it and
      // mark dist/cli.js executable after the bundle is written.
      name: 'cajupdf-cli-shebang',
      apply: 'build',
      closeBundle: async () => {
        const { chmodSync, readFileSync, writeFileSync, existsSync } = await import('node:fs')
        const cliPath = 'dist/cli.js'
        if (!existsSync(cliPath)) return
        const shebang = '#!/usr/bin/env node\n'
        const contents = readFileSync(cliPath, 'utf-8')
        if (!contents.startsWith('#!')) {
          writeFileSync(cliPath, shebang + contents)
        }
        chmodSync(cliPath, 0o755)
      },
    },
  ],
})
