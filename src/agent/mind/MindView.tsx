import { lazy, Suspense, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Segmented } from '../../components/Segmented.tsx'
import { Skeleton } from '../../components/Skeleton.tsx'
import { istToday } from '../../predictions/describe.ts'
import styles from './MindView.module.css'

const AgentMind = lazy(() => import('./AgentMind.tsx').then((m) => ({ default: m.AgentMind })))

const VIEWS = [
  { value: 'journal', label: 'Journal' },
  { value: 'mind', label: 'Mind' },
] as const

/** The Agent page shows its journal, or with `?view=mind` the agents' thinking as a live tree. */
export const mindOpen = (params: URLSearchParams) => params.get('view') === 'mind'

export function ViewSwitch() {
  const [params, setParams] = useSearchParams()
  return (
    <span className={styles.switch}>
      <Segmented
        label="View"
        options={VIEWS}
        value={mindOpen(params) ? 'mind' : 'journal'}
        onChange={(view) =>
          setParams((p) => {
            if (view === 'mind') p.set('view', view)
            else p.delete('view')
            return p
          })
        }
      />
    </span>
  )
}

/** Today's tree in the cockpit's dock, smaller and without the story line (UI-SPEC 7.2a). */
export function CompactMind() {
  const [today] = useState(() => istToday(Date.now()))
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <AgentMind session={today} compact />
    </Suspense>
  )
}

/** The selected session's tree, or today's followed live. */
export function MindView() {
  const [params] = useSearchParams()
  const [today] = useState(() => istToday(Date.now()))
  return (
    <Suspense fallback={<Skeleton rows={6} />}>
      <AgentMind session={params.get('session') ?? today} />
    </Suspense>
  )
}
