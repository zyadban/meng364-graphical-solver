import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** KaTeX ships every font three times; woff2 alone is enough for every browser we support. */
const woff2Only: Plugin = {
  name: 'katex-woff2-only', enforce: 'pre',
  transform(code, id) {
    if (!/katex(\.min)?\.css/.test(id)) return null;
    return { code: code.replace(/,\s*url\([^)]*\.(?:woff|ttf)\)\s*format\([^)]*\)/g, ''), map: null };
  },
};
// Everything (fonts, logos, math styles) is inlined into one index.html: no network at run time.
export default defineConfig({
  plugins: [woff2Only, preact(), viteSingleFile({ removeViteModuleLoader: true })],
  build: { target: 'es2020', assetsInlineLimit: 100_000_000, cssCodeSplit: false, reportCompressedSize: false },
});
