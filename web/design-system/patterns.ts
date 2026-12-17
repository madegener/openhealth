import type { ComponentType } from 'react'
import {
  AlignStartVertical, AppWindow, CalendarDays, CheckSquare, ChevronsUpDown, CircleDot,
  Columns2, Command, FileInput, Gauge, Group, Keyboard, LayoutPanelTop, List, ListChecks,
  Menu, MessageSquare, PanelLeft, PanelTop, Rows3, SlidersHorizontal, Table2, Tag,
  TextCursorInput, ToggleLeft,
} from 'lucide-react'

export const patterns = {
  Controls: { Toggle: ToggleLeft, ButtonGroup: Group, NativeCheckbox: CheckSquare, Radio: CircleDot,
    FileInput, Calendar: CalendarDays },
  Forms: { Label: Tag, FormField: TextCursorInput, FieldGroup: Columns2, FieldSet: SlidersHorizontal,
    Form: AppWindow, FormActions: AlignStartVertical },
  Navigation: { Command, Navigation: Menu, Sidebar: PanelLeft, Kbd: Keyboard, Pagination: Rows3 },
  Content: { Disclosure: ChevronsUpDown, Card: LayoutPanelTop, SectionHeader: PanelTop, Item: List, Table: Table2 },
  Status: { Progress: ListChecks, Meter: Gauge, Toast: MessageSquare },
}
type Pattern = { [K in keyof typeof patterns]: keyof typeof patterns[K] }[keyof typeof patterns]

const descriptions: Record<Pattern, string> = {
  Toggle: 'Switch a single option on or off. The button exposes its pressed state to assistive technology.',
  ButtonGroup: 'Group related buttons under one name. Try changing the active filter.',
  NativeCheckbox: 'Use a native checkbox when an existing form reads checked values through FormData.',
  Radio: 'Choose one version. Both radio buttons share the same field name.',
  FileInput: 'Choose a synthetic CSV file. This example keeps the file on your device.',
  Calendar: 'Move between months and select a date. The app can also highlight the current work week.',
  Label: 'Wrap a control in its label or link the two with htmlFor and id.',
  FormField: 'Connect validation feedback to the field while keeping its accessible name stable.',
  FieldGroup: 'Place related controls in two columns. They stack on narrow screens.',
  FieldSet: 'Use a legend to name a group. Unlock the group to enable all its controls.',
  Form: 'Preview the selected room using native form submission. The example runs locally.',
  FormActions: 'Keep secondary actions and the main action together at the bottom of a dialog.',
  Command: 'Filter the available views. Move with the arrow keys and press Enter to select a result.',
  Navigation: 'Use Up, Down, Home and End to move the focus. Press Enter to open a section.',
  Sidebar: 'Keep the current page visible in the main navigation. Try switching pages.',
  Kbd: 'Show the keyboard shortcut next to the action it invokes.',
  Pagination: 'Move between pages. The first and last pages disable the corresponding action.',
  Disclosure: 'Expand related information with a click or the Space key. Nested fields stay mounted.',
  Card: 'Keep the status, title and description of one item together.',
  SectionHeader: 'Pair a section title with an action that applies to the whole section.',
  Item: 'Combine a static heading and selectable rows in an ItemGroup.',
  Table: 'Use column headers and native table cells for values that can be compared across rows.',
  Progress: 'Show how many steps are complete. Finish the checklist to start over.',
  Meter: 'Show a measurement within a known range, such as occupied seats.',
  Toast: 'Announce a short confirmation without moving keyboard focus.',
}

// Render the exact file shown by the code viewer and copied to the clipboard.
const examples = import.meta.glob<ComponentType>('./examples/ui/*.tsx', { eager: true, import: 'default' })
const sources = import.meta.glob<string>('./examples/ui/*.tsx', { eager: true, query: '?raw', import: 'default' })

export const samples = Object.values(patterns).flatMap(group =>
  (Object.keys(group) as Pattern[]).map(name => {
    const path = './examples/ui/' + name + '.tsx'
    return { name, description: descriptions[name], Component: examples[path], code: sources[path] }
  }),
)
