// Bundles the task pane source (ES modules in src/) into public/taskpane.js.
//   node build.mjs            one-off production build
//   node build.mjs --watch    rebuild on change
//   node build.mjs --serve    watch + serve public/ on http://localhost:3000

import esbuild from 'esbuild';

const options = {
  entryPoints: { taskpane: 'src/main.js' },
  outdir: 'public',
  bundle: true,
  format: 'iife',
  target: ['es2019'],
  sourcemap: true,
  logLevel: 'info',
};

const args = process.argv.slice(2);
const watch = args.includes('--watch') || args.includes('--serve');

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  if (args.includes('--serve')) {
    const { hosts, port } = await ctx.serve({ servedir: 'public', port: 3000 });
    const host = hosts.includes('127.0.0.1') ? '127.0.0.1' : hosts[0];
    console.log(`Serving task pane at http://${host}:${port}/taskpane.html`);
  }
} else {
  await esbuild.build(options);
}
