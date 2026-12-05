/**
 * 构建 @deepseek-ai/dsh-desktop-plus-remote-access 的 client bundle。
 *
 * 入口：client/client.source.jsx（裸 ES module 源码，含 JSX）
 * 产物：client/client.js，包裹在 `window.__ModuleLoader__.load({ id, factory })` 中，
 * 与桌面插件/官方 client bundle 格式一致。产物入库：装进 profile 的 tarball 直接取它。
 * 入口必须是 .jsx —— esbuild 按扩展名走 jsx loader（automatic）；入口不能是已打包产物
 * （否则双层包装 → duplicate factory registration）。没有 wrapper 的裸 CJS 会被
 * ModuleLoader 直接忽略（注册永不执行 → 远程访问 tab 不出现，2026-10-27 实测）。
 */
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'

const PACKAGE_NAME = '@deepseek-ai/dsh-desktop-plus-remote-access'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const clientSrc = join(root, 'client', 'client.source.jsx')
const clientOut = join(root, 'client', 'client.js')

const result = await build({
  nodePaths: [join(root, 'node_modules')],
  entryPoints: [clientSrc],
  outfile: clientOut,
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  external: [
    'react',
    'react/jsx-runtime',
    // 官方 PLATFORM_MODULES（upstream packages/client/web/src/platform.ts）：
    // 由 ModuleLoader 的 require 提供。打进 bundle 会得到第二份 React 组件与第二套 CSS 模块类名。
    '@deepseek-ai/dsh-client-ui-primitives',
    '@deepseek-ai/dsh-client-ui-slots',
  ],
  banner: {
    js: `window.__ModuleLoader__.load({\n  id: ${JSON.stringify(PACKAGE_NAME)},\n  factory: (require) => {\nvar module = { exports: {} };\nvar exports = module.exports;\n`,
  },
  footer: {
    js: 'return module.exports;\n  }\n});\n',
  },
  logLevel: 'info',
})

if (result.errors.length > 0) process.exit(1)

// 产物要入库，必须与环境无关：esbuild 会给每个模块写一行源路径注释，而 pnpm 的 .pnpm 仓库
// 在独立仓库时就在本包根下、作为 workspace 成员时在仓库根（../../..），同一份源码会写出不同字节，
// 子仓库就会在每次构建后显示为已修改。这里把这些注释归一成仓库内的稳定形态。
const bundle = readFileSync(clientOut, 'utf8')
const normalized = bundle.replace(/^\/\/ (?:\.\.\/)+node_modules\//gm, '// node_modules/')
if (normalized !== bundle) writeFileSync(clientOut, normalized)

console.log(`✅ Built ${PACKAGE_NAME} client: ${clientOut}`)

