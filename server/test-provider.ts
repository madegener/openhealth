import type { IdentityProvider } from './keycloak.js'

// Imported only by tests. No test provider can be selected by deployment settings.
export const testProvider: IdentityProvider = {
  issuer: 'https://identity.example.invalid/realms/openhealth',
  appOrigin: 'https://practice.example.invalid',
  adminSub: 'b6a51a08-21db-4d35-9bf7-842854466255',
  accountUrl: 'https://identity.example.invalid/realms/openhealth/account/',
  adminUrl: 'https://identity.example.invalid/admin/openhealth/console/',
  idleSeconds: 300,
  async authorization() { throw new Error('No test authorization configured') },
  async authenticate() { throw new Error('No test identity configured') },
  async verifyLogout() { throw new Error('No test logout configured') },
  async active() { return true },
  async logout() { return this.appOrigin + '/' },
}
