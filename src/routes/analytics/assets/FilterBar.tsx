import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { FullEstablishment } from '@/ajax/establishments.ajax'
import { TRIGGER } from '@/routes/weeklyReport/assets/parts'
import { dayLabel, daysBetween } from '../format'
import { MAX_RANGE_DAYS, RANGE_PRESETS, presetOf, presetRange, validRange, type RangePreset } from '../filters'

/*  LA BARRA DE FILTROS DE LA ANALÍTICA: una sola, arriba de todo, y todas las gráficas responden a ella.
 *  - Locales: varios a la vez, o todos (ninguno marcado = todos los de quien entra). Por franquicia de una vez.
 *  - Días: atajos (7, 30, 90 días, este mes, el pasado, este año, 12 meses) o de un día a otro.
 *  - Turno: los dos, de día o de noche.
 *  - Años: solo en «Meses y años», que mira años enteros en vez de días.
 *  Cada uno es un botón que abre su panel; un clic fuera o Escape lo cierran.
 */

const Chevron = () => (
  <svg aria-hidden='true' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.2' strokeLinecap='round' strokeLinejoin='round' className='flex-none text-portal-muted'><path d='m6 9 6 6 6-6' /></svg>
)

function FilterIcon({ path }: { path: string }) {
  return (
    <span aria-hidden='true' className='inline-flex h-9 w-9 flex-none items-center justify-center rounded-[10px] bg-[#dfe9d4] text-[#2f5a1a] dark:bg-[#2f3a26] dark:text-[#9fe28a]'>
      <svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'><path d={path} /></svg>
    </span>
  )
}

// Trigger = «el botón de un filtro»: su icono, qué es y lo elegido. Abre su panel, que se cierra con un clic fuera o
// con Escape; el panel recibe `close` (con focus = true, el foco vuelve al botón). Lo de dentro se monta al abrir:
// un borrador que viva ahí parte cada vez de lo elegido
function Trigger({ icon, caption, value, children }: { icon: string; caption: string; value: string; children: (close: (focus?: boolean) => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const triggerId = useId()
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        document.getElementById(triggerId)?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, triggerId])
  // El foco vuelve al botón por su id: `close` lo llama quien pinta el panel
  const close = (focus = false) => {
    setOpen(false)
    if (focus) document.getElementById(triggerId)?.focus()
  }
  return (
    <div ref={rootRef} className='relative min-w-0 flex-[1_1_240px] sm:max-w-[360px]'>
      <button
        id={triggerId}
        type='button'
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
        className={`${TRIGGER} w-full ${open ? 'bg-portal-soft' : 'bg-portal-surface hover:bg-portal-soft dark:bg-portal-page dark:hover:bg-portal-soft'}`}
      >
        <FilterIcon path={icon} />
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='text-xs text-portal-muted'>{caption}</span>
          <span className='truncate text-[14.5px] font-semibold text-portal-ink'>{value}</span>
        </span>
        <Chevron />
      </button>
      {open && (
        <div id={panelId} className='absolute left-0 top-[calc(100%+10px)] z-30 w-[min(400px,calc(100vw-48px))] rounded-2xl bg-portal-surface p-3 shadow-[0_18px_40px_rgb(0_0_0/0.25)] ring-1 ring-portal-ring'>
          {children(close)}
        </div>
      )}
    </div>
  )
}

const Check = ({ on, partial = false }: { on: boolean; partial?: boolean }) => (
  <span aria-hidden='true' className={`inline-flex h-[18px] w-[18px] flex-none items-center justify-center rounded-[5px] ring-1 ring-inset ${on || partial ? 'bg-[#1f7a0a] text-white ring-[#1f7a0a] dark:bg-[#5fbf3f] dark:text-[#14210d] dark:ring-[#5fbf3f]' : 'ring-portal-ring'}`}>
    {on && <svg width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='3.2' strokeLinecap='round' strokeLinejoin='round'><path d='M5 12l5 5L20 7' /></svg>}
    {!on && partial && <span className='h-0.5 w-2 rounded bg-current' />}
  </span>
)


// ── LOCALES ──

type LocalsFilterProps = { items: FullEstablishment[]; selected: string[]; onChange: (ids: string[]) => void }

export function LocalsFilter({ items, selected, onChange }: LocalsFilterProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const chosen = new Set(selected)
  const all = selected.length === 0

  const text = query.trim().toLocaleLowerCase()
  const visible = items.filter(item => !text || `${item.name} ${item.franchiseName ?? ''}`.toLocaleLowerCase().includes(text))
  const groups = [...new Set(visible.map(item => item.franchiseName ?? ''))]
    .sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
    .map(name => ({ name, items: visible.filter(item => (item.franchiseName ?? '') === name).sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name)) }))

  // set = «cambia la selección»; marcarlos todos es lo mismo que «todos» (lista vacía)
  const set = (ids: Set<string>) => onChange(ids.size === 0 || ids.size === items.length ? [] : items.filter(item => ids.has(item._id)).map(item => item._id))
  const toggle = (id: string) => {
    const next = new Set(all ? [] : chosen)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    set(next)
  }
  const toggleGroup = (ids: string[]) => {
    const next = new Set(all ? [] : chosen)
    const every = ids.every(id => next.has(id))
    ids.forEach(id => (every ? next.delete(id) : next.add(id)))
    set(next)
  }

  const value = all
    ? t('analytics.filters.allLocals', { count: items.length })
    : selected.length === 1
      ? items.find(item => item._id === selected[0])?.name ?? '—'
      : t('analytics.filters.someLocals', { count: selected.length })

  return (
    <Trigger icon='M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6' caption={t('analytics.filters.locals')} value={value}>
      {close => (
        <>
          <label className='flex h-11 items-center gap-2 rounded-[11px] bg-portal-ctl px-3 ring-1 ring-inset ring-portal-line focus-within:ring-2 focus-within:ring-portal-ink'>
            <svg aria-hidden='true' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.2' strokeLinecap='round' strokeLinejoin='round' className='flex-none text-portal-muted'><circle cx='11' cy='11' r='7' /><path d='m20 20-3.5-3.5' /></svg>
            <span className='sr-only'>{t('analytics.filters.search')}</span>
            <input
              type='search'
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- al abrir el buscador lo que se quiere es escribir
              autoFocus
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder={t('analytics.filters.search')}
              className='h-10 min-w-0 flex-1 bg-transparent text-sm text-portal-ink outline-none placeholder:text-portal-muted'
            />
          </label>
          <div className='mt-2 flex max-h-[min(360px,55vh)] flex-col gap-0.5 overflow-y-auto'>
            {!text && (
              <button type='button' role='checkbox' aria-checked={all} onClick={() => onChange([])} className='flex min-h-11 items-center gap-3 rounded-[10px] px-2.5 text-left text-sm font-semibold text-portal-ink hover:bg-portal-ctl'>
                <Check on={all} />
                {t('analytics.filters.allLocals', { count: items.length })}
              </button>
            )}
            {groups.map(group => {
              const ids = group.items.map(item => item._id)
              const on = !all && ids.every(id => chosen.has(id))
              const partial = !all && !on && ids.some(id => chosen.has(id))
              return (
                <div key={group.name} className='flex flex-col gap-0.5'>
                  {group.name && groups.length > 1 && (
                    <button type='button' role='checkbox' aria-checked={partial ? 'mixed' : on} onClick={() => toggleGroup(ids)} className='mt-1.5 flex min-h-9 items-center gap-3 rounded-[10px] px-2.5 text-left text-[11.5px] font-semibold uppercase tracking-[0.04em] text-portal-muted hover:bg-portal-ctl'>
                      <Check on={on} partial={partial} />
                      {group.name}
                      <span className='ml-auto font-normal normal-case tracking-normal'>{group.items.length}</span>
                    </button>
                  )}
                  {group.items.map(item => (
                    <button
                      key={item._id}
                      type='button'
                      role='checkbox'
                      aria-checked={!all && chosen.has(item._id)}
                      onClick={() => toggle(item._id)}
                      className={`flex min-h-10 items-center gap-3 rounded-[10px] px-2.5 text-left hover:bg-portal-ctl ${item.isActive ? '' : 'opacity-75'} ${group.name && groups.length > 1 ? 'pl-7' : ''}`}
                    >
                      <Check on={!all && chosen.has(item._id)} />
                      <span className='min-w-0 flex-1 truncate text-sm text-portal-ink'>{item.name}</span>
                      {!item.isActive && <span className='rounded-full bg-portal-soft px-2 py-0.5 text-[11px] text-portal-muted'>{t('analytics.filters.inactive')}</span>}
                    </button>
                  ))}
                </div>
              )
            })}
            {visible.length === 0 && <p className='m-0 px-2 py-3 text-[13.5px] text-portal-muted'>{t('analytics.filters.noMatch', { query: query.trim() })}</p>}
          </div>
          <div className='mt-2 flex justify-end border-t border-portal-line pt-2'>
            <button type='button' onClick={() => close(true)} className='h-9 rounded-[10px] bg-portal-ink px-4 text-[13px] font-semibold text-portal-page'>
              {t('analytics.filters.done')}
            </button>
          </div>
        </>
      )}
    </Trigger>
  )
}


// ── DÍAS ──

type RangeFilterProps = { from: string; to: string; today: string; onChange: (range: { from: string; to: string }) => void }

export function RangeFilter({ from, to, today, onChange }: RangeFilterProps) {
  const { t, i18n } = useTranslation()
  const preset = presetOf(from, to, today)
  const label = (value: RangePreset) => t(`analytics.filters.preset.${value}`)
  const span = `${dayLabel(from, i18n.language)} – ${dayLabel(to, i18n.language)}${from.slice(0, 4) !== to.slice(0, 4) || to.slice(0, 4) !== today.slice(0, 4) ? ` ${to.slice(0, 4)}` : ''}`
  const value = preset === 'custom' ? span : `${label(preset)} · ${span}`

  return (
    <Trigger icon='M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 3v4M16 3v4M4 10h16' caption={t('analytics.filters.days')} value={value}>
      {close => (
        <>
          <div className='grid grid-cols-2 gap-1.5'>
            {RANGE_PRESETS.map(item => (
              <button
                key={item}
                type='button'
                aria-pressed={preset === item}
                onClick={() => { onChange(presetRange(item, today)); close() }}
                className={`h-10 rounded-[10px] px-3 text-left text-[13px] font-semibold ring-1 ring-inset ${preset === item ? 'bg-portal-soft text-portal-ink ring-portal-ink' : 'text-portal-ink ring-portal-line hover:bg-portal-ctl'}`}
              >
                {label(item)}
              </button>
            ))}
          </div>
          <CustomRange from={from} to={to} today={today} onApply={range => { onChange(range); close() }} />
        </>
      )}
    </Trigger>
  )
}

// CustomRange = «de un día a otro»: un borrador que parte de lo elegido cada vez que se abre el panel
function CustomRange({ from, to, today, onApply }: { from: string; to: string; today: string; onApply: (range: { from: string; to: string }) => void }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState({ from, to })
  const draftValid = !!draft.from && !!draft.to && validRange(draft.from, draft.to)
  return (
    <form
      className='mt-3 flex flex-col gap-2 border-t border-portal-line pt-3'
      onSubmit={event => {
        event.preventDefault()
        if (draftValid) onApply(draft)
      }}
    >
      <span className='text-xs font-semibold text-portal-muted'>{t('analytics.filters.custom')}</span>
      <div className='grid grid-cols-2 gap-2'>
        {(['from', 'to'] as const).map(field => (
          <label key={field} className='flex flex-col gap-1 text-[12px] text-portal-muted'>
            {t(`analytics.filters.${field}`)}
            <input
              type='date'
              value={draft[field]}
              max={today}
              onChange={event => setDraft(current => ({ ...current, [field]: event.target.value }))}
              className='h-10 rounded-[10px] bg-portal-ctl px-2.5 text-sm text-portal-ink ring-1 ring-inset ring-portal-line'
            />
          </label>
        ))}
      </div>
      {!draftValid && draft.from && draft.to && (
        <p className='m-0 text-[12px] text-portal-danger'>
          {draft.from > draft.to ? t('analytics.filters.badOrder') : t('analytics.filters.tooLong', { max: MAX_RANGE_DAYS, days: daysBetween(draft.from, draft.to) })}
        </p>
      )}
      <button type='submit' disabled={!draftValid} className='h-10 rounded-[10px] bg-portal-ink text-[13px] font-semibold text-portal-page disabled:opacity-40'>
        {t('analytics.filters.apply')}
      </button>
    </form>
  )
}


// ── AÑOS ──

type YearsFilterProps = { years: number[]; available: number[]; onChange: (years: number[]) => void; max: number }

export function YearsFilter({ years, available, onChange, max }: YearsFilterProps) {
  const { t } = useTranslation()
  const toggle = (year: number) => {
    const next = years.includes(year) ? years.filter(item => item !== year) : [...years, year].sort((a, b) => a - b)
    if (next.length === 0 || next.length > max) return
    onChange(next)
  }
  return (
    <div className='flex min-w-0 flex-[1_1_280px] flex-col justify-center gap-1 rounded-[13px] bg-portal-surface px-3.5 py-2 dark:bg-portal-page'>
      <span className='text-xs text-portal-muted'>{t('analytics.filters.years', { max })}</span>
      <div className='flex flex-wrap gap-1.5'>
        {available.map(year => {
          const on = years.includes(year)
          return (
            <button
              key={year}
              type='button'
              aria-pressed={on}
              onClick={() => toggle(year)}
              className={`h-8 rounded-full px-3 font-plex-mono text-[12.5px] font-semibold ring-1 ring-inset ${on ? 'bg-portal-ink text-portal-page ring-portal-ink' : 'text-portal-ink ring-portal-line hover:bg-portal-ctl'}`}
            >
              {year}
            </button>
          )
        })}
      </div>
    </div>
  )
}
