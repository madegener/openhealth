import Link from 'next/link'
import { CodeBlock, Pre } from 'fumadocs-ui/components/codeblock'
import { entries, groups, operations, operationURL, type Schema, type Operation } from '@/lib/reference'

function Method({ value }: { value: string }) {
  return <span className="method" data-method={value}>{value}</span>
}

export function Reference() {
  return <div className="inventory not-prose">
    {groups.map(group => {
      const ops = operations.filter(op => op.group === group.id)
      return <details key={group.id} id={group.id} open={group.id === 'modules'}>
        <summary>{group.title} <small>{ops.length} operations · {group.version}</small></summary>
        <p>{group.description}</p>
        {ops.map(op => <Link key={op.slug} href={operationURL(op)} prefetch={false}>
          <Method value={op.method} />
          <span>{op.title}<code>{op.endpoint}</code></span>
        </Link>)}
      </details>
    })}
  </div>
}

function label(schema: Schema) {
  if (schema.enum) return schema.enum.join(' | ')
  if (schema.const !== undefined) return JSON.stringify(schema.const)
  if (schema.format) return schema.format
  if (schema.oneOf || schema.anyOf) return 'alternatives'
  if (Array.isArray(schema.type)) return schema.type.join(' | ')
  return schema.type || 'object'
}

function SchemaBlock({ schema }: { schema: Schema }) {
  const shape = schema.items || schema
  return <>
    {shape.properties && <ul className="fields">{Object.entries(shape.properties).map(([field, spec]) =>
      <li key={field}><code>{field}</code> {shape.required?.includes(field) && <small>required</small>} {label(spec)}
        {spec.description && <p>{spec.description}</p>}</li>
    )}</ul>}
    <details className="schema">
      <summary>View full schema</summary>
      <CodeBlock><Pre><code>{JSON.stringify(schema, null, 2)}</code></Pre></CodeBlock>
    </details>
  </>
}

function Content({ value }: { value: Operation['body'] }) {
  if (!value) return null
  return <>
    {value.description && <p>{value.description}</p>}
    {Object.entries(value.headers ?? {}).map(([name, header]) =>
      <p key={name}><code>{name}</code> {header.description ?? (header.schema && label(header.schema))}</p>)}
    {Object.entries(value.content ?? {}).map(([type, media]) => <div key={type}>
      <code>{type}</code>
      {media.schema && <SchemaBlock schema={media.schema} />}
    </div>)}
  </>
}

export function OperationPage({ op }: { op: Operation }) {
  const group = groups.find(g => g.id === op.group)!
  const isEntry = entries.includes(op)
  return <div className="operation">
    <div className="endpoint"><Method value={op.method} /><code>{op.endpoint}</code></div>
    <div className="origin"><Link href="/api/reference/">{group.title}</Link> · {group.version} · <code>{op.slug}</code></div>
    {op.description && <p>{op.description}</p>}
    {isEntry && <p>Use this route for <strong>{group.title.toLowerCase()}</strong>. <Link href="/api/reference/#entry-variants">Compare all three variants</Link>.</p>}
    {op.slug === 'moduleHistory' && <p>The current server can also return <code>module.community</code>. This event is absent from the older contract below.</p>}
    {op.slug === 'writeQuotaEntry' && <p>Supply <code>draftRevision</code> to check and close your own draft when saving.</p>}
    {(op.group === 'reservations' || op.slug === 'createModuleEntry') &&
      <p><Link href="/modules/reservations/">Test bookings, private feedback and a module update</Link></p>}
    {op.group === 'portfolio' && <p><Link href="/api/portfolio/">Try an offline handover and check a receipt</Link></p>}
    {op.group === 'network' && <p><Link href="/api/network/">Prepare a question and check the practice reply</Link></p>}
    {op.group === 'household' && <p><Link href="/api/household/">Test a shared time window and a changed booking</Link></p>}
    <h2 id="access">Access</h2>
    {op.requiresSession
      ? <p>Use a <Link href="/api/sessions/">signed-in session</Link> with its cookie and matching <code>X-OpenHealth-Session</code> header.</p>
      : op.group === 'household'
        ? <p>Use the patient app without a staff session. Send the receipt code only in the JSON body with <code>credentials: 'omit'</code>. Omit all authorization and session headers.</p>
        : <p>Use the patient app without a staff session. Send the encrypted question file with <code>credentials: 'omit'</code>. Omit all authorization and session headers.</p>}
    {op.permissions.length > 0 && <ul className="rights">{op.permissions.map(p => <li key={p}><code>{p}</code></li>)}</ul>}
    {op.group === 'pilot' && (op.endpoint.includes('/coverage/') || op.endpoint.includes('/links')) && <p>Practice administrators only.</p>}
    {op.group !== 'pilot' && <details className="scope" open={['billing','quota','team','documents','portfolio','network','household'].includes(op.group)}>
      <summary>Contract scope</summary><p>{group.description}</p>
    </details>}
    <h2 id="request">Request</h2>
    <CodeBlock><Pre><code>{op.method + ' ' + op.endpoint}</code></Pre></CodeBlock>
    {op.parameters.map(param => <details className="param" key={param.in + param.name}>
      <summary><code>{param.name}</code> <small>{param.in} · {param.required ? 'required' : 'optional'}</small></summary>
      {param.description && <p>{param.description}</p>}
      <SchemaBlock schema={param.schema} />
    </details>)}
    {op.body ? <><h3>Request body</h3><Content value={op.body} /></> : <p>No request body.</p>}
    {['moduleCatalog','previewManifest'].includes(op.slug) && <p><Link href="/api/sessions/#read-the-catalog">See the local module example</Link></p>}
    {op.slug === 'updateAppointment' && <p><Link href="/api/writes/">Try an appointment update</Link></p>}
    <h2 id="responses">Responses</h2>
    {Object.entries(op.responses).map(([status, value]) => <details className="response" key={status} open={status.startsWith('2')}>
      <summary><strong>{status}</strong> {value.description}</summary>
      <Content value={{ ...value, description: undefined }} />
      {!value.content && !value.headers && <p>No response schema in this contract.</p>}
    </details>)}
    <p>For validation, permission or conflict errors, see <Link href="/api/writes/">Writes and errors</Link>.</p>
  </div>
}
