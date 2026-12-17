import { ToggleButton, ToggleButtonGroup } from 'react-aria-components/ToggleButtonGroup'

export function ToggleGroup<T extends string>({ label, options, value, onChange }: {
  label: string, options: readonly T[], value: T, onChange: (value: T) => void,
}) {
  return <ToggleButtonGroup data-slot="toggle-group" aria-label={label} selectionMode="single" disallowEmptySelection
    className="segmented tw:flex tw:h-button tw:rounded-[9px] tw:bg-[#f1f3f7] tw:p-[3px]"
    selectedKeys={[value]} onSelectionChange={keys => {
      const next = options.find(option => keys.has(option))
      if (next !== undefined) onChange(next)
    }}>
    {options.map(option => <ToggleButton key={option} id={option} data-slot="toggle-group-item"
      className="tw:rounded-[6px] tw:px-[15px] tw:text-[13px] tw:font-[520] tw:text-[#657083] tw:hover:text-primary tw:data-selected:bg-background tw:data-selected:font-[590] tw:data-selected:text-[#202d42] tw:data-selected:[box-shadow:0_1px_3px_#15294521,0_0_0_1px_#172a4508]">
      {option}
    </ToggleButton>)}
  </ToggleButtonGroup>
}
