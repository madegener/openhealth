import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/navigation'

export default function Pages() {
  const [page, setPage] = useState(1)
  return <Pagination aria-label="Room pages">
    <Button variant="outline" isDisabled={page === 1} onPress={() => setPage(page - 1)}>Back</Button>
    <small aria-live="polite">{page} of 3</small>
    <Button variant="outline" isDisabled={page === 3} onPress={() => setPage(page + 1)}>Next</Button>
  </Pagination>
}
