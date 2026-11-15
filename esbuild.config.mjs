import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

const common = {
  bundle: true,
  sourcemap: true,
  minify: false,
  logLevel: 'info',
};

/** @type {import('esbuild').BuildOptions[]} */
const builds = [
  {
    ...common,
    entryPoints: ['src/extension.ts'],
    outfile: 'dist/extension.js',
    external: ['vscode'],
    format: 'cjs',
    platform: 'node',
    target: 'node18',
  },
  {
    ...common,
    entryPoints: ['media/webview/main.ts'],
    outfile: 'dist/webview/main.js',
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
  },
  {
    ...common,
    entryPoints: ['media/webview/decoder/worker.ts'],
    outfile: 'dist/webview/decoder-worker.js',
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
  },
];

async function run() {
  if (watch) {
    const contexts = await Promise.all(builds.map((b) => esbuild.context(b)));
    await Promise.all(contexts.map((c) => c.watch()));
    console.log('watching...');
  } else {
    await Promise.all(builds.map((b) => esbuild.build(b)));
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
