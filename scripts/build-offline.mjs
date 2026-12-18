import { readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const publicDir = join(root, 'public');
const mimeTypes = new Map([
  ['.glb', 'model/gltf-binary'],
  ['.hdr', 'application/octet-stream'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript'],
  ['.wasm', 'application/wasm'],
]);

async function embedAssets(directory, assets) {
  for (const entry of await readdir(join(publicDir, directory), { withFileTypes: true })) {
    const path = directory + '/' + entry.name;
    if (entry.isDirectory()) {
      await embedAssets(path, assets);
      continue;
    }
    const type = mimeTypes.get(extname(entry.name));
    if (type) assets[path] = [type, (await readFile(join(publicDir, path))).toString('base64')];
  }
}

const assets = {};
await Promise.all(['models', 'textures', 'hdri', 'data/basis'].map(directory =>
  embedAssets('assets/' + directory, assets)));

const { output } = await build({
  root,
  configFile: false,
  base: './',
  publicDir: false,
  build: {
    write: false,
    cssCodeSplit: false,
    modulePreload: false,
    assetsInlineLimit: () => true,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});

const chunks = output.filter(file => file.type === 'chunk');
const [app] = chunks;
const styles = output.filter(file => file.fileName.endsWith('.css'));
const page = output.find(file => file.fileName === 'index.html');
if (!page || chunks.length !== 1 || app.imports.length ||
    app.dynamicImports.some(name => name !== app.fileName) ||
    styles.length !== 1 || output.length !== 3) {
  const files = output.map(({ fileName, imports, dynamicImports }) => ({ fileName, imports, dynamicImports }));
  throw new Error('离线版需要将页面、样式和脚本全部内嵌。' + JSON.stringify(files));
}

const bootstrap = `
  (() => {
    const element = document.getElementById('offline-assets');
    const assets = JSON.parse(element.textContent);
    const urls = new Map();
    element.remove();
    globalThis.offlineTwinAsset = url => {
      const path = url.replace(/^\\.\\//, '');
      if (urls.has(path)) return urls.get(path);
      if (!Object.hasOwn(assets, path)) return;
      const [type, encoded] = assets[path];
      const bytes = typeof Uint8Array.fromBase64 === 'function'
        ? Uint8Array.fromBase64(encoded)
        : Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type }));
      urls.set(path, blobUrl);
      delete assets[path];
      return blobUrl;
    };
  })();
`;

const html = String(page.source)
  .replace(/<!-- server-only:start -->[\s\S]*?<!-- server-only:end -->/g, '')
  .replace(/<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/, '')
  .replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/, '')
  .replace('</head>', () => '<style>\n' + styles[0].source + '\n</style>\n</head>')
  .replace('</body>', () => [
    '<script id="offline-assets" type="application/json">' + JSON.stringify(assets) + '</script>',
    '<script>' + bootstrap + '</script>',
    '<script type="module">\n' + app.code.replace(/<\/script/gi, '<\\/script') + '\n</script>',
    '</body>',
  ].join('\n'));

const filename = '大型商业与展示中心综合体智慧安全监测平台.html';
await writeFile(join(root, filename), html);
console.log(`已生成 ${filename}（${(Buffer.byteLength(html) / 1024 ** 2).toFixed(1)} MiB，${Object.keys(assets).length} 项内嵌资源）`);
