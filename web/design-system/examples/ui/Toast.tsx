import { useEffect, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Toast } from '@/components/ui/feedback'
import { Button } from '@/components/ui/button'

export default function Confirmation() {
  const [visible, show] = useState(false)
  useEffect(() => {
    if (!visible) return
    const timer = setTimeout(() => show(false), 3500)
    return () => clearTimeout(timer)
  }, [visible])
  return <>
    <Button onPress={() => show(true)}>Show notification</Button>
    {visible && <Toast><CheckCircle2 size={17}/>Room updated</Toast>}
  </>
}
