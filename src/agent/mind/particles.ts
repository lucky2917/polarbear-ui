import styles from './particles.module.css'

const PARTICLE_MS = 1_100

/** The class of the layer the dots move in, placed in the links' coordinates. */
export const particleLayer = styles.layer

export const motionPath = () => typeof CSS !== 'undefined' && CSS.supports('offset-path', 'path("M 0 0 L 1 1")')

/** Sends one dot, with `label` beside it when given, along the path `d` in `layer`'s coordinates, then removes it. */
export function spawn(layer: HTMLElement, d: string, label: string | undefined, tone: string) {
  const path = `path("${d}")`
  const items = [Object.assign(document.createElement('span'), { className: styles.particle })]
  if (label) items.push(Object.assign(document.createElement('span'), { className: styles.carry, textContent: label }))
  for (const el of items) {
    el.dataset.tone = tone
    el.style.setProperty('offset-path', path)
    layer.append(el)
    const run = el.animate(
      [{ offsetDistance: '0%', opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { offsetDistance: '100%', opacity: 0 }],
      { duration: PARTICLE_MS, easing: 'cubic-bezier(.65, 0, .35, 1)' },
    )
    run.onfinish = () => el.remove()
    run.oncancel = () => el.remove()
  }
}
