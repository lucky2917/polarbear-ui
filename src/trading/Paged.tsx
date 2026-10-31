import { useState, type ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import type { Page } from '../data/contract.ts'
import { useRequest, type RequestState } from '../data/useRequest.ts'
import styles from './Paged.module.css'

type LoadedProps<T> = { request: RequestState<T>; failed: string; children: (data: T) => ReactNode }

/** UI-SPEC 9.2: skeleton while loading, one line and Retry on failure, then the panel. */
export function Loaded<T>({ request, failed, children }: LoadedProps<T>) {
  if (request.failed) {
    return (
      <div className={styles.state}>
        <ErrorState message={failed} onRetry={request.retry} />
      </div>
    )
  }
  if (request.data === undefined) return <Skeleton />
  return children(request.data)
}

type PagedProps<T> = {
  /** Names the list; when it changes, paging starts again from the first page. */
  query: string
  load: (cursor: string | undefined) => Promise<Page<T>>
  empty: string
  failed: string
  children: (items: T[]) => ReactNode
}

/** A list the engine pages with `cursor=` (UI-SPEC 10), one page at a time with Previous and Next. */
export function Paged<T>({ query, load, empty, failed, children }: PagedProps<T>) {
  // The cursors that led to the page shown; none for the first page.
  const [trail, setTrail] = useState<{ query: string; cursors: string[] }>({ query, cursors: [] })
  const cursors = trail.query === query ? trail.cursors : []
  const cursor = cursors.at(-1)
  const page = useRequest(`${query}|${cursor ?? ''}`, () => load(cursor))

  return (
    <Loaded request={page} failed={failed}>
      {({ items, next }) =>
        items.length === 0 && cursors.length === 0 ? (
          <p className={table.empty}>{empty}</p>
        ) : (
          <>
            {children(items)}
            {(cursors.length > 0 || next) && (
              <nav className={styles.pager} aria-label="Pages">
                <Button variant="ghost" size={28} disabled={cursors.length === 0} onClick={() => setTrail({ query, cursors: cursors.slice(0, -1) })}>
                  Previous
                </Button>
                <span className={styles.number}>Page {cursors.length + 1}</span>
                <Button variant="ghost" size={28} disabled={!next} onClick={() => next && setTrail({ query, cursors: [...cursors, next] })}>
                  Next
                </Button>
              </nav>
            )}
          </>
        )
      }
    </Loaded>
  )
}
