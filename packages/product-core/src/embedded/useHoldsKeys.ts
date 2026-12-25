import { useEffect } from 'react'

/**
 * Tracks whether the reader's last press or focus was inside an embed. Spread
 * the result on the embed's root element.
 *
 * A capture listener on `window` runs before React's own, even in an app
 * mounted on `document`, so each event releases the keys and one inside the
 * embed takes them back. React's events bubble through portals, so the embed's
 * menus and dialogs count as inside.
 */
export function useHoldsKeys(root: { setHoldsKeys: (arg: boolean) => void }) {
  useEffect(() => {
    const release = () => {
      root.setHoldsKeys(false)
    }
    release()
    window.addEventListener('pointerdown', release, true)
    window.addEventListener('focusin', release, true)
    return () => {
      window.removeEventListener('pointerdown', release, true)
      window.removeEventListener('focusin', release, true)
    }
  }, [root])
  const hold = () => {
    root.setHoldsKeys(true)
  }
  return { onPointerDownCapture: hold, onFocusCapture: hold }
}
