import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  optimizeDeps: {
    entries: ['index.html'],
    include: [
      'three',
      'three/addons/geometries/RoundedBoxGeometry.js',
      'three/addons/utils/BufferGeometryUtils.js',
    ],
  },
  server: {
    watch: { ignored: ['**/.world-check/**', '**/.study/**', '**/checks/**', '**/media/**', '**/refs/**'] },
  },
  build: { target: 'es2022' },
})

