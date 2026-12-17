export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { purgeExpired } = await import('./server/survey-db')
  purgeExpired()
  setInterval(() => {
    try {
      purgeExpired()
    } catch {
      console.error('Abgelaufene Umfrageantworten konnten nicht gelöscht werden.')
    }
  }, 3_600_000).unref()
}
