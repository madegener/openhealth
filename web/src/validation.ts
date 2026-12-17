import {z} from 'zod'

// Configure before any application schema is constructed. Browsers block the
// library's dynamic-code probe under the app and offline reader CSP.
z.config({jitless:true})
