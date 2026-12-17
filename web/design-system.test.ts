import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

// Check actual JSX, including lazy routes and offline readers. Ignore markup in strings and comments.
const controls = new Set([
  'a','button','input','label','select','textarea','form','fieldset','details','summary','dialog',
  'nav','kbd','table','tr','th','td','meter','progress',
])
const interactiveRoles = new Set(['button','link','switch','checkbox','radio','tab','option','slider'])

test('App und Offline-Ansichten verwenden die gemeinsamen Bedienelemente', () => {
  const violations: string[] = []
  for (const dir of ['src','portfolio']) {
    const root = new URL('./' + dir + '/', import.meta.url)
    for (const file of readdirSync(root, {recursive:true, encoding:'utf8'})) {
      const name = file.replaceAll('\\','/')
      if (!name.endsWith('.tsx') || name.startsWith('components/ui/')) continue
      const path = fileURLToPath(new URL(name,root))
      const source = ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true)
      function visit(node: ts.Node) {
        if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
          const tag = node.tagName.getText(source)
          const interactive = node.attributes.properties.some(attr => ts.isJsxAttribute(attr) &&
            (attr.name.getText(source) === 'onClick' ||
             (attr.name.getText(source) === 'role' && attr.initializer && ts.isStringLiteral(attr.initializer) &&
              interactiveRoles.has(attr.initializer.text))))
          if (controls.has(tag) || (/^[a-z]/.test(tag) && interactive)) {
            const {line} = source.getLineAndCharacterOfPosition(node.getStart(source))
            violations.push(dir+'/'+name+':'+(line+1)+' <'+tag+'>')
          }
        }
        ts.forEachChild(node,visit)
      }
      visit(source)
    }
  }
  assert.deepEqual(violations, [], 'Bedienelemente aus components/ui verwenden. ' + violations.join(', '))
})
