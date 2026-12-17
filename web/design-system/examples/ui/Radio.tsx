import { Radio } from '@/components/ui/input'
import { FieldSet, Label } from '@/components/ui/field'

export default function Revision() {
  return <FieldSet className="compare">
    <legend>Choose a version</legend>
    <Label><Radio name="version" value="saved" defaultChecked/>Saved</Label>
    <Label><Radio name="version" value="local"/>Draft</Label>
  </FieldSet>
}
