import { useCallback, useEffect, useRef, useState } from 'react'
import {
  LORRY_STATUSES,
  MPA_VALUES,
  currentFloat,
  expectedSpillOff,
  fmtM3,
  fmtSigned,
  fmtTime,
  fromDayKey,
  parseAmount,
  round2,
  shiftDay,
  toDayKey,
  type Load,
} from './lib.ts'
import { addLoad, deleteLoad, fetchDay, onRemoteChange, setFloatOverride, updateLoad, type DayData } from './supabase.ts'
import { Sheet } from './Sheet.tsx'
import { Wheel } from './Wheel.tsx'

type Open = { kind: 'add' } | { kind: 'float' } | { kind: 'load'; id: string } | null

export function App() {
  const today = toDayKey(new Date())
  const [day, setDay] = useState(today)
  const [data, setData] = useState<DayData | null>(null)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [open, setOpen] = useState<Open>(null)
  const request = useRef(0)
  const dayRef = useRef(day)
  dayRef.current = day

  const refresh = useCallback(async (which: string) => {
    const mine = ++request.current
    try {
      const fresh = await fetchDay(which)
      if (mine !== request.current) return
      setData(fresh)
      setFailed(false)
    } catch {
      if (mine === request.current) setFailed(true)
    }
  }, [])

  useEffect(() => {
    setData(null)
    setOpen(null)
    void refresh(day)
  }, [day, refresh])

  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && void refresh(dayRef.current)
    const stop = onRemoteChange(() => void refresh(dayRef.current))
    document.addEventListener('visibilitychange', again)
    window.addEventListener('online', again)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener('online', again)
    }
  }, [refresh])

  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(t)
  }, [notice])

  /** Show the change straight away, save it, and put things back if the save fails. */
  const save = async (work: () => Promise<unknown>, optimistic?: (d: DayData) => DayData) => {
    if (optimistic) setData((d) => (d ? optimistic(d) : d))
    try {
      await work()
    } catch {
      setNotice('Not saved. Check your signal and try again.')
    }
    await refresh(dayRef.current)
  }

  const patchLoad = (id: string, patch: Partial<Omit<Load, 'id' | 'day'>>) =>
    save(
      () => updateLoad(id, patch),
      (d) => ({ ...d, loads: d.loads.map((l) => (l.id === id ? { ...l, ...patch } : l)) }),
    )

  const go = (by: number) => {
    const next = shiftDay(day, by)
    if (next <= today) setDay(next)
  }

  // Swipe right for the day before, left for the day after.
  const touch = useRef<{ x: number; y: number } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => {
    touch.current = open ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current
    touch.current = null
    if (!start) return
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) go(dx > 0 ? -1 : 1)
  }

  const date = fromDayKey(day)
  const isToday = day === today
  const loads = data?.loads ?? []
  const float = data ? currentFloat(data.openingFloat, loads) : null
  const confirmedToday = data ? round2(currentFloat(0, loads)) : 0
  const waiting = loads.filter((l) => l.float_delta === null && l.job_m3 !== null).length
  const openLoad = open?.kind === 'load' ? loads.find((l) => l.id === open.id) : undefined

  return (
    <div className="app" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <header className="day">
        <button className="day-step" onClick={() => go(-1)} aria-label="Previous day">
          <Chevron dir="left" />
        </button>
        <div className="day-name">
          <h1>{date.toLocaleDateString('en-AU', { weekday: 'long' })}</h1>
          <p>{date.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <button className="day-step" onClick={() => go(1)} disabled={isToday} aria-label="Next day">
          <Chevron dir="right" />
        </button>
      </header>

      {!isToday && (
        <button className="back-today" onClick={() => setDay(today)}>
          Back to today
        </button>
      )}

      <section className="float" aria-live="polite">
        <div className="float-top">
          <span className="float-label">Float</span>
          <button className="float-set" onClick={() => setOpen({ kind: 'float' })} disabled={!data}>
            Set opening float
          </button>
        </div>
        <p className="float-value">
          {float === null ? '–' : fmtM3(float)}
          <span>m³</span>
        </p>
        {data && (
          <p className="float-note">
            {data.override !== null ? 'Opening float set by hand at ' : 'Opened at '}
            {fmtM3(data.openingFloat)} m³
            {confirmedToday !== 0 && `, ${fmtSigned(confirmedToday)} m³ confirmed ${isToday ? 'today' : 'that day'}`}
            {waiting > 0 && `. ${waiting} ${waiting === 1 ? 'load' : 'loads'} waiting to be confirmed`}
          </p>
        )}
      </section>

      <main className="loads">
        {failed && !data ? (
          <div className="empty">
            <p>Can't reach the server.</p>
            <button className="btn" onClick={() => void refresh(day)}>
              Try again
            </button>
          </div>
        ) : !data ? (
          <p className="empty">Loading orders</p>
        ) : loads.length === 0 ? (
          <p className="empty">{isToday ? 'No orders yet today. Add the first load below.' : 'No orders on this day.'}</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">m³</th>
                <th scope="col">MPa</th>
                <th scope="col">Time</th>
                <th scope="col">Truck</th>
                <th scope="col" className="num">
                  Float
                </th>
              </tr>
            </thead>
            <tbody>
              {loads.map((l) => {
                const expected = expectedSpillOff(l.order_m3, l.job_m3)
                const status = LORRY_STATUSES.find((s) => s.value === l.lorry_status)?.label
                return (
                  <tr
                    key={l.id}
                    className={l.completed ? 'is-done' : ''}
                    tabIndex={0}
                    onClick={() => setOpen({ kind: 'load', id: l.id })}
                    onKeyDown={(e) => e.key === 'Enter' && setOpen({ kind: 'load', id: l.id })}
                  >
                    <td className="amount">
                      {l.completed && <Tick />}
                      {fmtM3(l.order_m3)}
                    </td>
                    <td>{l.mpa}</td>
                    <td>{fmtTime(l.ordered_at)}</td>
                    <td className="truck">
                      {l.truck_number || <span className="faint">Add</span>}
                      {status && <small>{status}</small>}
                    </td>
                    <td className="num">
                      {l.float_delta !== null ? (
                        fmtSigned(l.float_delta)
                      ) : expected !== null ? (
                        <span className="pending">{fmtSigned(expected)}?</span>
                      ) : (
                        <span className="faint">–</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </main>

      {isToday && (
        <footer className="dock">
          <button className="btn btn-primary" onClick={() => setOpen({ kind: 'add' })} disabled={!data}>
            Add order
          </button>
        </footer>
      )}

      {notice && (
        <p className="notice" role="alert">
          {notice}
        </p>
      )}

      {open?.kind === 'add' && (
        <AddOrder
          onClose={() => setOpen(null)}
          onAdd={async (order_m3, mpa, truck_number) => {
            setOpen(null)
            await save(() => addLoad({ day: today, order_m3, mpa, truck_number }))
          }}
        />
      )}

      {open?.kind === 'float' && data && (
        <OpeningFloat
          data={data}
          onClose={() => setOpen(null)}
          onSet={async (value) => {
            setOpen(null)
            await save(() => setFloatOverride(day, value))
          }}
        />
      )}

      {openLoad && (
        <LoadSheet
          key={openLoad.id}
          load={openLoad}
          onClose={() => setOpen(null)}
          onPatch={(patch) => patchLoad(openLoad.id, patch)}
          onDelete={async () => {
            setOpen(null)
            await save(
              () => deleteLoad(openLoad.id),
              (d) => ({ ...d, loads: d.loads.filter((l) => l.id !== openLoad.id) }),
            )
          }}
        />
      )}
    </div>
  )
}

function AddOrder({
  onClose,
  onAdd,
}: {
  onClose: () => void
  onAdd: (orderM3: number, mpa: number, truck: string | null) => void
}) {
  const [amount, setAmount] = useState('')
  const [truck, setTruck] = useState('')
  const [mpa, setMpa] = useState(() => {
    const last = Number(localStorage.getItem('concreazy.mpa'))
    return MPA_VALUES.includes(last) ? last : 40
  })
  const parsed = parseAmount(amount)
  const valid = parsed !== null && parsed > 0

  return (
    <Sheet title="New order" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          localStorage.setItem('concreazy.mpa', String(mpa))
          onAdd(parsed, mpa, truck.trim() || null)
        }}
      >
        <label className="field">
          <span>Order amount</span>
          <div className="unit-input">
            <input
              inputMode="decimal"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              enterKeyHint="done"
            />
            <em>m³</em>
          </div>
        </label>

        <div className="field">
          <span>Concrete strength, MPa</span>
          <Wheel values={MPA_VALUES} value={mpa} onChange={setMpa} label="Concrete strength in MPa" />
        </div>

        <label className="field">
          <span>Truck number, if you have it</span>
          <input
            inputMode="numeric"
            pattern="[0-9]*"
            value={truck}
            onChange={(e) => setTruck(e.target.value.replace(/\D/g, ''))}
            placeholder="Add later"
            enterKeyHint="done"
          />
        </label>

        <button className="btn btn-primary" disabled={!valid}>
          Add order
        </button>
        <p className="hint">The order time is stamped when you add it.</p>
      </form>
    </Sheet>
  )
}

function OpeningFloat({
  data,
  onClose,
  onSet,
}: {
  data: DayData
  onClose: () => void
  onSet: (value: number | null) => void
}) {
  const [text, setText] = useState(fmtM3(data.openingFloat))
  const parsed = parseAmount(text)
  const valid = parsed !== null && parsed >= 0

  return (
    <Sheet title="Opening float" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) onSet(parsed)
        }}
      >
        <label className="field">
          <span>Float at the start of this day</span>
          <div className="unit-input">
            <input inputMode="decimal" autoFocus value={text} onChange={(e) => setText(e.target.value)} />
            <em>m³</em>
          </div>
        </label>
        <button className="btn btn-primary" disabled={!valid}>
          Set opening float
        </button>
        {data.override !== null && (
          <button type="button" className="btn" onClick={() => onSet(null)}>
            Go back to the carried-over float
          </button>
        )}
        <p className="hint">Amounts confirmed back to float during the day are added on top of this.</p>
      </form>
    </Sheet>
  )
}

function LoadSheet({
  load,
  onClose,
  onPatch,
  onDelete,
}: {
  load: Load
  onClose: () => void
  onPatch: (patch: Partial<Omit<Load, 'id' | 'day'>>) => void
  onDelete: () => void
}) {
  const [job, setJob] = useState(load.job_m3 === null ? '' : fmtM3(load.job_m3))
  const [truck, setTruck] = useState(load.truck_number ?? '')
  const [editing, setEditing] = useState(false)
  const [actual, setActual] = useState('')
  const [sureDelete, setSureDelete] = useState(false)

  const jobM3 = job.trim() === '' ? null : parseAmount(job)
  const jobValid = job.trim() === '' || (jobM3 !== null && jobM3 >= 0)
  const expected = jobValid ? expectedSpillOff(load.order_m3, jobM3) : null
  const confirmed = load.float_delta
  const basis = confirmed ?? expected ?? 0
  const outOfFloat = basis < 0
  const actualM3 = parseAmount(actual)
  const actualValid = actualM3 !== null && actualM3 >= 0

  const saveJob = () => {
    if (jobValid && jobM3 !== load.job_m3) onPatch({ job_m3: jobM3 })
  }
  const saveTruck = () => {
    const next = truck.trim() || null
    if (next !== load.truck_number) onPatch({ truck_number: next })
  }
  const confirm = (delta: number) => {
    onPatch({ job_m3: jobM3, float_delta: round2(delta), float_confirmed_at: new Date().toISOString() })
    setEditing(false)
  }
  const startEdit = () => {
    setActual(fmtM3(Math.abs(basis)))
    setEditing(true)
  }

  return (
    <Sheet title={`${fmtM3(load.order_m3)} m³ at ${load.mpa} MPa`} onClose={onClose}>
      <div className="form">
        <p className="ordered">Ordered {fmtTime(load.ordered_at)}</p>

        <label className="field">
          <span>Truck number</span>
          <input
            inputMode="numeric"
            pattern="[0-9]*"
            value={truck}
            onChange={(e) => setTruck(e.target.value.replace(/\D/g, ''))}
            onBlur={saveTruck}
            placeholder="Not set"
            enterKeyHint="done"
          />
        </label>

        <div className="field">
          <span>Lorry status</span>
          <div className="status" role="radiogroup" aria-label="Lorry status">
            {LORRY_STATUSES.map((s) => (
              <button
                key={s.value}
                role="radio"
                aria-checked={load.lorry_status === s.value}
                className={load.lorry_status === s.value ? 'is-on' : ''}
                onClick={() => onPatch({ lorry_status: s.value })}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span>Job amount</span>
          <div className="unit-input">
            <input
              inputMode="decimal"
              value={job}
              onChange={(e) => setJob(e.target.value)}
              onBlur={saveJob}
              placeholder="What the job takes"
              enterKeyHint="done"
            />
            <em>m³</em>
          </div>
        </label>

        <div className="spill">
          {expected === null ? (
            <p className="hint">Enter the job amount to see the expected spill off.</p>
          ) : (
            <p className="spill-line">
              <span>{expected < 0 ? 'Short of the job by' : 'Expected spill off'}</span>
              <strong>{fmtM3(Math.abs(expected))} m³</strong>
            </p>
          )}

          {confirmed !== null && !editing && (
            <>
              <p className="spill-line is-confirmed">
                <span>{confirmed < 0 ? 'Taken out of float' : 'Added to float'}</span>
                <strong>{fmtM3(Math.abs(confirmed))} m³</strong>
              </p>
              <div className="row">
                <button className="btn" onClick={startEdit}>
                  Edit
                </button>
                <button className="btn" onClick={() => onPatch({ float_delta: null, float_confirmed_at: null })}>
                  Undo
                </button>
              </div>
            </>
          )}

          {confirmed === null && expected !== null && !editing && (
            <div className="row">
              <button className="btn btn-primary" onClick={() => confirm(expected)}>
                {expected === 0
                  ? 'Confirm nothing back to float'
                  : `Confirm ${fmtM3(Math.abs(expected))} m³ ${expected < 0 ? 'out of' : 'back to'} float`}
              </button>
              <button className="btn" onClick={startEdit}>
                Edit
              </button>
            </div>
          )}

          {editing && (
            <>
              <label className="field">
                <span>{outOfFloat ? 'Actual amount out of float' : 'Actual amount back to float'}</span>
                <div className="unit-input">
                  <input inputMode="decimal" autoFocus value={actual} onChange={(e) => setActual(e.target.value)} />
                  <em>m³</em>
                </div>
              </label>
              <div className="row">
                <button
                  className="btn btn-primary"
                  disabled={!actualValid}
                  onClick={() => actualValid && confirm(outOfFloat ? -actualM3 : actualM3)}
                >
                  Confirm {outOfFloat ? 'out of' : 'back to'} float
                </button>
                <button className="btn" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>

        <button
          className={'complete' + (load.completed ? ' is-on' : '')}
          role="checkbox"
          aria-checked={load.completed}
          onClick={() =>
            onPatch({ completed: !load.completed, completed_at: load.completed ? null : new Date().toISOString() })
          }
        >
          <span className="box">{load.completed && <Tick />}</span>
          {load.completed ? 'Load complete' : 'Tick off as complete'}
        </button>

        <button
          className="btn-quiet danger"
          onClick={() => (sureDelete ? onDelete() : setSureDelete(true))}
          onBlur={() => setSureDelete(false)}
        >
          {sureDelete ? 'Tap again to delete this load' : 'Delete this load'}
        </button>
      </div>
    </Sheet>
  )
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <path
        d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Tick() {
  return (
    <svg className="tick" viewBox="0 0 24 24" width="18" height="18" aria-label="Complete">
      <path d="M4 12.5l5.5 5.5L20 7" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
