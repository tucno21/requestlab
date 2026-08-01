import * as esbuild from 'esbuild';

const production = process.argv.includes('--production');
const watch = !production;

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: ['src/extension.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node18',
  outfile: 'dist/extension.js',
  external: [
    'vscode',
    // Native node modules
    '@grpc/grpc-js',
    '@grpc/proto-loader',
    'google-protobuf',
    'grpc-js-reflection-client',
    'system-ca',
    'socks-proxy-agent',
    // Native peer deps that should stay external
    'fsevents'
  ],
  sourcemap: production ? false : 'inline',
  minify: production,
  treeShaking: true,
  logLevel: 'info',
  loader: { '.node': 'file' }
};

async function main() {
  if (watch) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
    console.log('[esbuild] watching...');
  } else {
    await esbuild.build(options);
    console.log('[esbuild] build complete');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
