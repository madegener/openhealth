const configured = process.env.OPENHEALTH_DEMO_URL?.trim()
const local = process.env.NODE_ENV === 'development' && configured === 'http://127.0.0.1:5175/'
export const demoUrl = configured?.startsWith('https://') || local
  ? configured
  : 'https://demo.openhealth.whatifthis.works/'
