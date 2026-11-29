import { lazy, Suspense } from 'react'
import { useMediaQuery, useStillScene } from '../../hook/useStillScene'
import WatchList from './WatchList'
import ProposalA from './proposals/a/ProposalA'
import ProposalB from './proposals/b/ProposalB'
import ProposalC from './proposals/c/ProposalC'
import type { CardsVariant, SectionsVariant } from '../landing.content'
import './proposals/proposals.css'

/*  LO QUE SIGUE A LA PORTADA EN '/': «Lo que vigilamos» —en escritorio, la sala en 3D que avanza con el scroll
 *  (SalaVigilada, cargada aparte); en el teléfono, con movimiento reducido o mientras se descarga, las seis familias
 *  en tarjetas (WatchList)— y, después, una de las tres propuestas para el resto de la página. Todo dentro del mismo
 *  <main>, donde los momentos de taste-skill buscan sus secciones. Solo pinta.
 */

// SalaVigilada = «la sala en 3D»: solo se descarga donde se va a enseñar
const SalaVigilada = lazy(() => import('../salaVigilada/SalaVigilada'))

type RootSectionsProps = {
  // cardsVariant = «cuál de las tres opciones de movimiento llevan las tarjetas de «Lo que se vigila»»
  cardsVariant: CardsVariant
  // sectionsVariant = «cuál de las tres propuestas sigue a las tarjetas»
  sectionsVariant: SectionsVariant
}

// PROPOSALS = «la propuesta de cada letra»
const PROPOSALS: Record<SectionsVariant, () => React.JSX.Element> = {
  a: ProposalA,
  b: ProposalB,
  c: ProposalC,
}

export default function RootSections({ cardsVariant, sectionsVariant }: RootSectionsProps) {
  const Proposal = PROPOSALS[sectionsVariant]
  // withSala = «aquí va la sala en 3D»: pantalla ancha (el texto y la escena caben uno al lado del otro) y con movimiento
  const still = useStillScene()
  const wide = useMediaQuery('(min-width: 1024px)')
  const withSala = wide && !still
  return (
    <>
      {withSala ? (
        // Mientras se descarga, las tarjetas de siempre
        <Suspense fallback={<WatchList variant={cardsVariant} />}>
          <SalaVigilada />
        </Suspense>
      ) : (
        <WatchList variant={cardsVariant} />
      )}
      <Proposal />
    </>
  )
}
