export const padDate = (day: string) => day.split('-').reverse().join('.')

export function saveFile(blob:Blob, filename:string) {
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
