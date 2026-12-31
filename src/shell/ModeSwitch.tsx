import { useNavigate } from 'react-router'
import { Segmented } from '../components/Segmented.tsx'
import { useValue } from '../data/live.ts'
import { chooseMode, mode, MODE_HOME, type Mode } from './mode.ts'

const MODES = [
  { value: 'classic', label: 'Dashboard' },
  { value: 'cockpit', label: 'Terminal' },
] as const

/** Classic or Terminal; choosing one opens where it starts, then `onChosen` runs, as when a sheet closes. */
export function ModeSwitch({ onChosen }: { onChosen?: () => void }) {
  const current = useValue(mode)
  const navigate = useNavigate()
  return (
    <Segmented
      label="Layout"
      options={MODES}
      value={current}
      onChange={(next: Mode) => {
        chooseMode(next)
        navigate(MODE_HOME[next])
        onChosen?.()
      }}
    />
  )
}
