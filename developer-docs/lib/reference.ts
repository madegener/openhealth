import data from '@/.generated/reference.json'

export type Schema = {
  type?: string | string[]
  format?: string
  enum?: unknown[]
  const?: unknown
  description?: string
  properties?: Record<string, Schema>
  required?: string[]
  oneOf?: Schema[]
  anyOf?: Schema[]
  allOf?: Schema[]
  items?: Schema
}
type Content = {
  description?: string
  content?: Record<string, {schema?: Schema}>
  headers?: Record<string, {description?: string, schema?: Schema}>
}
export interface Operation {
  group: string
  slug: string
  title: string
  description: string
  method: string
  endpoint: string
  requiresSession: boolean
  permissions: string[]
  parameters: {name: string, in: string, required?: boolean, description?: string, schema: Schema}[]
  body: Content | null
  responses: Record<string, Content>
}

export const operations: Operation[] = data.operations as unknown as Operation[]
export const groups = data.groups
export const operationURL = (op: Operation) => '/api/reference/' + op.group + '/' + op.slug + '/'
export const sections = ['Access', 'Request', 'Responses']
export const entries = operations.filter(op => op.endpoint.endsWith('/{patientId}/entries'))

