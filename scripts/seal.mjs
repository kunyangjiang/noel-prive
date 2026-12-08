// 把本机的附加层（src/encore/，不进仓库）打成一个文件，用口令加密成 public/encore.bin。
// 口令在 src/encore/.token（第一次运行时随机生成）；仓库里只有密文。
// 用法：node scripts/seal.mjs
import { build } from 'vite';
import { webcrypto as crypto } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = resolve(root, 'src/encore');
if (!existsSync(resolve(dir, 'extras.js'))) { console.error('没有附加层：src/encore/extras.js 不存在'); process.exit(1); }

const tokFile = resolve(dir, '.token');
if (!existsSync(tokFile)) {
  const raw = crypto.getRandomValues(new Uint8Array(16));
  writeFileSync(tokFile, Buffer.from(raw).toString('base64url') + '\n');
}
const token = readFileSync(tokFile, 'utf8').trim();

const out = await build({
  configFile: false, logLevel: 'warn', root,
  build: {
    write: false, minify: true, assetsInlineLimit: 1e9,
    lib: { entry: resolve(dir, 'extras.js'), formats: ['es'], fileName: 'x' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const files = (Array.isArray(out) ? out : [out]).flatMap(o => o.output);
const js = files.filter(f => f.type === 'chunk');
if (js.length !== 1) { console.error('应该只打出一个文件，实际：', js.map(f => f.fileName)); process.exit(1); }
const code = js[0].code;
if (/\bimport\s*[\s{*"']|\bimport\(/.test(code.replace(/import\.meta/g, ''))) console.warn('注意：打包结果里还有 import，解密后可能加载不了');

const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iter = 210000;
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(token), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(code)));
const b = u => Buffer.from(u).toString('base64');
writeFileSync(resolve(root, 'public/encore.bin'), JSON.stringify({ v: 1, iter, salt: b(salt), iv: b(iv), data: b(data) }));
console.log(`encore.bin：明文 ${(code.length / 1024).toFixed(0)} KB → 密文 ${(data.length / 1024).toFixed(0)} KB`);
