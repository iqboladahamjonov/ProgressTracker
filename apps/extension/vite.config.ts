import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Source files (Pixabay, user-supplied) in the repo's sounds/ folder → packaged slug names. */
const SOUNDS: Record<string, string> = {
  'microwave-timer.mp3': 'universfield-microwave-timer-117077.mp3',
  'race-start-beeps.mp3': 'transcendedlifting-race-start-beeps-125125.mp3',
  'alarm-clock.mp3': 'universfield-alarm-clock-ringing-229175.mp3',
  'heart-monitor.mp3': 'universfield-heart-monitor-beep-153306.mp3',
};

function copySounds(): Plugin {
  return {
    name: 'copy-sounds',
    apply: 'build',
    writeBundle(options) {
      const out = `${options.dir ?? here('./dist')}/sounds`;
      mkdirSync(out, { recursive: true });
      for (const [slug, source] of Object.entries(SOUNDS)) {
        const src = here(`../../sounds/${source}`);
        if (!existsSync(src)) throw new Error(`Missing sound file: sounds/${source}`);
        copyFileSync(src, `${out}/${slug}`);
      }
      // The MIT notice (with the original author's copyright) ships inside the package.
      copyFileSync(here('../../LICENSE'), `${options.dir ?? here('./dist')}/LICENSE`);
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
  plugins: [copySounds()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: mode === 'development',
    target: 'chrome120',
    modulePreload: false,
    rollupOptions: {
      input: {
        popup: here('./popup.html'),
        app: here('./app.html'),
        offscreen: here('./offscreen.html'),
        sw: here('./src/sw.ts'),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  test: { include: ['test/**/*.test.ts'] },
}));
