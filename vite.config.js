import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// Every page must be listed here for `npm run build`. The dev server finds them on its own
export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        home: resolve(import.meta.dirname, 'index.html'),
        search: resolve(import.meta.dirname, 'search.html'),
        service: resolve(import.meta.dirname, 'service.html'),
      },
    },
  },
})
