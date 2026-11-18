// Search engines read a public page's own title, summary and address from the rendered page; leaving one restores
// index.html's, so the app's pages never carry a public page's.

import { useEffect } from 'react'

const SITE = 'https://polarbearr.app'

const description = document.head.querySelector<HTMLMetaElement>('meta[name="description"]')
const DEFAULTS = { title: document.title, description: description?.content ?? '' }

type PageMeta = {
  /** Left out, index.html's title and summary stay. */
  title?: string
  description?: string
  /** The page's own address, for its canonical link. */
  path?: string
  /** Keeps a page that is not for search, such as sign-in, out of the results. */
  noindex?: boolean
}

function addToHead(tag: 'link' | 'meta', attributes: Record<string, string>) {
  const element = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  return document.head.appendChild(element)
}

export function usePageMeta({ title, description: text, path, noindex = false }: PageMeta) {
  useEffect(() => {
    document.title = title ?? DEFAULTS.title
    description?.setAttribute('content', text ?? DEFAULTS.description)
    const added = [
      ...(path === undefined ? [] : [addToHead('link', { rel: 'canonical', href: SITE + path })]),
      ...(noindex ? [addToHead('meta', { name: 'robots', content: 'noindex' })] : []),
    ]
    return () => {
      document.title = DEFAULTS.title
      description?.setAttribute('content', DEFAULTS.description)
      for (const element of added) element.remove()
    }
  }, [title, text, path, noindex])
}
