import { z } from 'zod'

export const billingText = (max:number) => z.string().trim().min(1,'Bitte ausfüllen.')
  .max(max,`Bitte höchstens ${max} Zeichen eingeben.`)
  .regex(/^[^\0-\x09\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]+$/,'Bitte die Eingabe prüfen.')
export const billingDay = z.iso.date('Bitte ein gültiges Datum eingeben.')
  .refine(value=>value>='0001-01-01','Bitte das Jahr prüfen.')

export const invoiceHeader = z.strictObject({
  issuer:billingText(150), issuerAddress:billingText(350), taxId:billingText(60),
  recipient:billingText(150), recipientAddress:billingText(350), terms:billingText(600),
  note:billingText(1000).or(z.literal('')).optional(), due:billingDay,
  taxRate:z.literal([0,7,19]), exemption:billingText(350).or(z.literal('')).optional(),
})
