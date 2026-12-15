// SPDX-License-Identifier: AGPL-3.0-only
// Test data only. Applications install the manifest, never this test contract.
import { z } from 'zod'

const example = z.strictObject({
  formId: z.string().regex(/^[a-z][a-z0-9-]{0,62}$/),
  values: z.record(z.string().regex(/^[a-z][a-zA-Z0-9-]{0,62}$/), z.union([
    z.string().max(10000), z.number(),
    z.strictObject({ entry: z.int().min(1).max(50) }).describe('Position eines früheren Eintrags in entries, beginnend bei 1.'),
  ])),
})

export const moduleProbe = z.strictObject({
  format: z.literal('openhealth-sdk-probe-v1'),
  synthetic: z.literal(true),
  entries: z.array(example).min(1).max(50).describe('Gültige Einträge für alle Formulare in der Reihenfolge ihrer Anlage.'),
  invalid: z.array(example).min(1).max(50).describe('Beispiele, deren Felder der Server ablehnen muss.'),
})

export type ProbeEntry = z.infer<typeof example>
