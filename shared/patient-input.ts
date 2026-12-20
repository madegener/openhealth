import { z } from 'zod'
import { calendarDate } from './dates.js'

export const patientInput = z.strictObject({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  birthDate: z.iso.date().refine(day => day >= '0001-01-01' && day <= calendarDate(), {
    error: 'Das Geburtsdatum ist ungültig oder liegt in der Zukunft.',
  }),
  phone: z.string().trim().max(80),
  email: z.string().trim().max(254).email().or(z.literal('')),
  address: z.string().trim().max(500),
  insurance: z.string().trim().max(200),
})
