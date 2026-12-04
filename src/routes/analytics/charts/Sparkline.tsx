import { useElementWidth } from '@/routes/shiftReports/sheets/useElementWidth'

/*  UNA MINIGRÁFICA: la forma de una serie, sin ejes, para comparar muchos locales de un vistazo (múltiplos pequeños).
 *  Con `max` todas comparten la misma escala; sin él, cada una usa la suya (la forma, no el tamaño). Decorativa: la
 *  cifra va escrita al lado.
 */
type SparklineProps = { values: number[]; max?: number; color?: string; height?: number }

export default function Sparkline({ values, max, color = 'var(--an-s1)', height = 36 }: SparklineProps) {
  const [ref, width] = useElementWidth()
  const top = max ?? Math.max(1, ...values)
  const x = (index: number) => (values.length <= 1 ? width / 2 : (index * (width - 4)) / (values.length - 1) + 2)
  const y = (value: number) => height - 3 - (Math.max(0, value) / (top || 1)) * (height - 6)
  const line = values.map((value, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join('')
  const area = values.length ? `${line}L${x(values.length - 1).toFixed(1)},${height}L${x(0).toFixed(1)},${height}Z` : ''
  return (
    <div ref={ref} aria-hidden='true' className='w-full' style={{ height }}>
      {width > 0 && values.length > 0 && (
        <svg width={width} height={height} className='block'>
          <path d={area} fill={color} fillOpacity='0.12' />
          <path d={line} fill='none' stroke={color} strokeWidth='1.75' strokeLinejoin='round' strokeLinecap='round' />
        </svg>
      )}
    </div>
  )
}
