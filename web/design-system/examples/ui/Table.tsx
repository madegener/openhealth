import { Table, TableHead, TableRow, TableCell } from '@/components/ui/table'

export default function Capacity() {
  return <Table aria-label="Room capacity">
    <thead><TableRow><TableHead>Room</TableHead><TableHead>Seats</TableHead></TableRow></thead>
    <tbody>
      <TableRow><TableCell>Studio 1</TableCell><TableCell>2</TableCell></TableRow>
      <TableRow><TableCell>Studio 2</TableCell><TableCell>4</TableCell></TableRow>
    </tbody>
  </Table>
}
