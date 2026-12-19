// npm prepack runs in packages/<name>. Only the entry point's dependency tree
// may enter the archive. Keep the matching TypeScript source next to the build.
import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../', import.meta.url))
const name = basename(process.cwd())
if (process.cwd() !== join(root, 'packages', name)) throw Error('Run npm pack from a package directory.')
const rootDir = join(root, 'shared')
const outDir = resolve('dist')
const program = ts.createProgram([join(rootDir, 'interfaces', name + '.ts')], {
  rootDir, outDir, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.NodeNext,
  strict: true, types: [], declaration: true, skipLibCheck: true, noEmitOnError: true,
})
rmSync(outDir, { recursive: true, force: true })
const result = program.emit()
if (result.emitSkipped) throw Error(ts.formatDiagnostics(result.diagnostics, ts.createCompilerHost({})))
for (const file of program.getSourceFiles()) {
  if (file.isDeclarationFile) continue
  const path = relative(rootDir, file.fileName)
  if (!/^(?:interfaces\/\w+|hmv\/(model|coverage|rules)|dates|strict-json)\.ts$/.test(path))
    throw Error('Unexpected shared source ' + path)
  const target = join(outDir, 'src', path)
  mkdirSync(dirname(target), { recursive: true })
  copyFileSync(file.fileName, target)
}
copyFileSync(join(root, 'LICENSE'), join(outDir, 'LICENSE'))
