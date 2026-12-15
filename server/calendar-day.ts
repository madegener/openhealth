import {z} from 'zod'

export const day = z.iso.date().refine(value=>value>='0001-01-01')
