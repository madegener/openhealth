import roadmap from './roadmap.json'

export const current = roadmap.version.split('.').slice(0, 2).join('.')
export const edition = current + ' Alpha'
export const labSteps = roadmap.groups.flatMap(group => group.steps.filter(step => step.lab))
