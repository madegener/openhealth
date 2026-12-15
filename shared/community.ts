import type {ModuleManifest} from './modules.js'

export interface CommunityCandidate {
  manifest:ModuleManifest
  sha256:string
  blocked?:string
  installed?:string
  added:string[]
  removed:string[]
}

export interface CommunityReview {
  catalog:string
  revision:number
  expires:number
  anchor:string
  digest:string
  items:CommunityCandidate[]
}
