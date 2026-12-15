import type {ModuleManifest} from './modules.js'
import type {PracticeProfile} from './profiles.js'

export const marketKinds={module:'Modul',form:'Formular',profile:'Praxisprofil'}
export interface MarketPackage {
  id:string
  version:string
  sha256:string
  kind:keyof typeof marketKinds
  name:string
  author:string
  source:string
  maintainedUntil?:string
  compatible?:string[]
}
export interface MarketOffer extends MarketPackage {
  manifest?:ModuleManifest
  profile?:PracticeProfile
  conflicts:string[]
  blocked?:string
  installed?:{version:string,active:boolean}
}
export interface MarketSnapshot {
  digest:string
  revision:number
  expires:number
  recalls:string[]
  blocks:string[]
}
export interface MarketSource {
  id:string
  catalog:string
  anchor:string
  local?:MarketSnapshot
  candidate?:MarketSnapshot
  recovery?:MarketSnapshot
  error?:string
  recoveryError?:string
  paused:boolean
  offers:MarketOffer[]
}
export interface MarketplaceReview {
  version:string
  revision:number
  sources:MarketSource[]
}
