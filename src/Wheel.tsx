import { useEffect, useLayoutEffect, useRef } from 'react'

const ROW = 48

/** A rolling selector: flick up and down, the value in the middle band is the one chosen. */
export function Wheel({
  values,
  value,
  onChange,
  label,
}: {
  values: number[]
  value: number
  onChange: (v: number) => void
  label: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const settle = useRef<number | undefined>(undefined)

  useLayoutEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = Math.max(0, values.indexOf(value)) * ROW
    // Only position on mount; after that the wheel owns its scroll position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => () => window.clearTimeout(settle.current), [])

  const pick = (index: number) => {
    const i = Math.min(values.length - 1, Math.max(0, index))
    if (values[i] !== value) onChange(values[i])
    return i
  }

  const onScroll = () => {
    const el = ref.current
    if (!el) return
    pick(Math.round(el.scrollTop / ROW))
    window.clearTimeout(settle.current)
    settle.current = window.setTimeout(() => {
      const i = pick(Math.round(el.scrollTop / ROW))
      if (Math.abs(el.scrollTop - i * ROW) > 1) el.scrollTo({ top: i * ROW, behavior: 'smooth' })
    }, 120)
  }

  const step = (by: number) => {
    const el = ref.current
    const i = pick(values.indexOf(value) + by)
    el?.scrollTo({ top: i * ROW, behavior: 'smooth' })
  }

  return (
    <div className="wheel">
      <div
        ref={ref}
        className="wheel-scroll"
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={values[0]}
        aria-valuemax={values[values.length - 1]}
        aria-valuenow={value}
        onScroll={onScroll}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') (e.preventDefault(), step(1))
          if (e.key === 'ArrowUp') (e.preventDefault(), step(-1))
        }}
      >
        {values.map((v) => (
          <div
            key={v}
            className={'wheel-row' + (v === value ? ' is-picked' : '')}
            onClick={() => step(values.indexOf(v) - values.indexOf(value))}
          >
            {v}
          </div>
        ))}
      </div>
      <div className="wheel-band" aria-hidden="true" />
    </div>
  )
}
