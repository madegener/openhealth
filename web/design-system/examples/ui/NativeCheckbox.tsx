import { NativeCheckbox } from '@/components/ui/input'
import { Label } from '@/components/ui/field'

export default function Options() {
  return <Label className="checkbox"><NativeCheckbox name="weekends" defaultChecked/>Include weekends</Label>
}
