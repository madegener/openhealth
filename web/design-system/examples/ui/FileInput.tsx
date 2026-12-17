import { FileInput } from '@/components/ui/input'
import { Label } from '@/components/ui/field'

export default function FilePicker() {
  return <Label>Sample CSV<FileInput accept=".csv" name="example"/></Label>
}
