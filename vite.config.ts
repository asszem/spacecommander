import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build, defineConfig } from 'vite'

// A classic inline script works on file://, where browsers block module imports.
export default defineConfig({
  plugins: [{
    name: 'standalone-sound-test',
    apply: 'build',
    async writeBundle({ dir }) {
      const result = await build({
        configFile: false,
        logLevel: 'error',
        build: {
          write: false,
          lib: { entry: 'src/ui/soundTest.ts', formats: ['iife'], name: 'SoundTest' },
        },
      })
      const bundle = Array.isArray(result) ? result[0] : result
      if (!('output' in bundle)) throw new Error('Missing sound test bundle')
      const html = await readFile('sound-test.html', 'utf8')
      const script = bundle.output[0].code.replaceAll('</script', '<\\/script')
      await writeFile(resolve(dir!, 'sound-test.html'), html.replace(/<script>[^]*?<\/script>/, () => `<script>${script}</script>`))
    },
  }],
})
