// A module never gets to supply the prefix or override another module's rights.
export function formPermission(moduleId: string, formId: string, mode: 'read' | 'write') {
  return [moduleId, formId, mode].join('.')
}
