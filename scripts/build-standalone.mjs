import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outFile = path.join(rootDir, 'nebula-haiku.html');

async function main() {
  const result = await build({
    root: rootDir,
    configFile: false,
    logLevel: 'silent',
    plugins: [react(), tailwindcss()],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      write: false,
      minify: 'esbuild',
      cssCodeSplit: false,
      assetsInlineLimit: 100000000,
      lib: {
        entry: path.join(rootDir, 'src/main.tsx'),
        name: 'NebulaHaiku',
        formats: ['iife'],
        fileName: () => 'bundle.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  const outputs = Array.isArray(result) ? result : [result];
  let jsCode = '';
  let cssCode = '';

  for (const out of outputs) {
    if (!('output' in out)) continue;
    for (const item of out.output) {
      if (item.type === 'chunk' && item.isEntry) {
        jsCode = item.code;
      } else if (item.type === 'asset' && item.fileName.endsWith('.css')) {
        cssCode += typeof item.source === 'string' ? item.source : item.source.toString();
      }
    }
  }

  if (!jsCode) {
    throw new Error('Failed to produce standalone JS bundle.');
  }

  // Safely escape any closing script tags inside string literals
  const safeJs = jsCode.replace(/<\/script>/gi, '<\\/script>');

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#ffffff" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <title>haiko</title>
    <style>${cssCode}</style>
  </head>
  <body class="bg-white text-[#2D2D2D] antialiased selection:bg-neutral-900/10">
    <div id="root"></div>
    <script>${safeJs}</script>
  </body>
</html>
`;

  fs.writeFileSync(outFile, html, 'utf8');
  // Keep GitHub Pages /docs/index.html synced with the standalone bundle
  const docsDir = path.join(rootDir, 'docs');
  fs.mkdirSync(docsDir, { recursive: true });
  fs.writeFileSync(path.join(docsDir, 'index.html'), html, 'utf8');
  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Built standalone file: ${outFile} (${kb} kB) and synced docs/index.html`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
