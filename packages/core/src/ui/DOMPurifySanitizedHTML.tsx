import { useLayoutEffect, useRef } from 'react'

import dompurify from 'dompurify'
import { observer } from 'mobx-react'

import { rewriteAnchors } from './rewriteAnchors.ts'

// What setHTML leaves out and DOMPurify keeps: anything that loads from another
// server when shown, which would send it whatever the address was built from,
// and forms
const SAME_AS_SET_HTML = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: [
    'audio',
    'form',
    'img',
    'input',
    'picture',
    'source',
    'style',
    'video',
  ],
  FORBID_ATTR: ['background', 'style'],
}

const DOMPurifySanitizedHTML = observer(function DOMPurifySanitizedHTML({
  value,
  unlink,
  className,
}: {
  value: string
  unlink: boolean
  className?: string
}) {
  const spanRef = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const el = spanRef.current
    if (el) {
      rewriteAnchors(el, unlink)
    }
  }, [value, unlink])

  return (
    <span
      ref={spanRef}
      className={className}
      // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
      dangerouslySetInnerHTML={{
        __html: dompurify.sanitize(value, SAME_AS_SET_HTML),
      }}
    />
  )
})

export default DOMPurifySanitizedHTML
