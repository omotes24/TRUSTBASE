import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// base: './' で GitHub Pages のサブパスでも、ファイルを直接開いても動く（画面の切り替えは # で行う）。
// `npm run build:single` は 1 つの HTML にまとめた版（配布・プレビュー用）を dist-single/ に出す。
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [react(), viteSingleFile()] : [react()],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist' },
  test: { include: ['src/**/*.test.ts'] },
}));
