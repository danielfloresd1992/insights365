/*  UN RANKING EN BARRAS HORIZONTALES. Solo pinta.
 *
 *  Una fila por elemento (un local, un plato, una alerta): su nombre, la barra y la cifra escrita al lado, en el color
 *  del texto (la barra solo dice cuánto). Una sola medida y un solo color: el orden ya lo dice todo. Las barras
 *  arrancan en cero y terminan redondeadas. `highlight` resalta una fila y atenúa las demás.
 *
 *  @param items   { key, label, sublabel?, value (null = sin dato), note? }
 *  @param format  cómo se escribe un valor
 */
export type RankItem = { key: string; label: string; sublabel?: string; value: number | null; note?: string }

type RankBarsProps = {
  items: RankItem[]
  format: (value: number) => string
  label: string
  color?: string
  highlight?: string | null
  empty?: string
}

export default function RankBars({ items, format, label, color = 'var(--an-s1)', highlight = null, empty = '—' }: RankBarsProps) {
  const max = Math.max(0, ...items.map(item => item.value ?? 0))
  if (!items.length) return <p className='m-0 py-6 text-center text-[13.5px] text-portal-muted'>{empty}</p>
  return (
    <ol aria-label={label} className='m-0 flex list-none flex-col gap-2 p-0'>
      {items.map((item, index) => {
        const dimmed = highlight !== null && highlight !== item.key
        return (
          <li key={item.key} className={`grid grid-cols-[minmax(0,13rem)_1fr_auto] items-center gap-3 text-[13px] ${dimmed ? 'opacity-45' : ''}`}>
            <span className='flex min-w-0 items-baseline gap-2'>
              <span aria-hidden='true' className='w-5 flex-none text-right font-plex-mono text-[11px] text-portal-muted'>{index + 1}</span>
              <span className='min-w-0'>
                <span className='block truncate font-medium text-portal-ink' title={item.label}>{item.label}</span>
                {item.sublabel && <span className='block truncate text-[11.5px] text-portal-muted'>{item.sublabel}</span>}
              </span>
            </span>
            <span aria-hidden='true' className='relative h-2.5 rounded-full bg-portal-soft'>
              {item.value !== null && item.value > 0 && max > 0 && (
                <span className='absolute inset-y-0 left-0 rounded-full' style={{ width: `${Math.max(1.5, (item.value / max) * 100)}%`, background: color }} />
              )}
            </span>
            <span className='min-w-[4.5rem] text-right font-plex-mono text-[12.5px] tabular-nums text-portal-ink'>
              {item.value === null ? '—' : format(item.value)}
              {item.note && <span className='block text-[11px] text-portal-muted'>{item.note}</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
