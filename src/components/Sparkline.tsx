import styles from './Sparkline.module.css'

type Props = { values: readonly number[]; width?: number; height?: number; label?: string }

/** UI-SPEC 7.2: a line without axes, in `--up` or `--down` by where it ends against where it began. */
export function Sparkline({ values, width = 56, height = 20, label }: Props) {
  if (values.length < 2) return <span className={styles.empty} style={{ width, height }} aria-hidden="true" />
  const low = Math.min(...values)
  const high = Math.max(...values)
  const span = high - low || 1
  const points = values.map((v, i) => `${((i / (values.length - 1)) * width).toFixed(1)},${(height - 1 - ((v - low) / span) * (height - 2)).toFixed(1)}`).join(' ')
  return (
    <svg
      className={styles.spark}
      data-sign={Math.sign(values.at(-1)! - values[0])}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <polyline points={points} />
    </svg>
  )
}
