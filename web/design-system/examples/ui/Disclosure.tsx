import { Disclosure, DisclosureTrigger } from '@/components/ui/disclosure'

export default function Equipment() {
  return <Disclosure>
    <DisclosureTrigger>Available equipment</DisclosureTrigger>
    <p>Two mats and a balance ball.</p>
  </Disclosure>
}
