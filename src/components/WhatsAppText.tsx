import { Fragment, useMemo } from 'react'
import { parseWhatsApp, type WaInline } from '@/libs/whatsappText'

/*  UN TEXTO DE WHATSAPP CON SU FORMATO: negritas, cursivas, tachados, código, listas y citas, como se ven en el grupo
 *  y no con sus asteriscos. Las cuentas están en libs/whatsappText; aquí solo se pinta. Hereda la letra, el tamaño y
 *  el color de donde se ponga (className).
 */
export default function WhatsAppText({ text, className = '' }: { text: string; className?: string }) {
  const blocks = useMemo(() => parseWhatsApp(text), [text])
  return (
    <div className={`flex flex-col gap-2 [overflow-wrap:anywhere] ${className}`}>
      {blocks.map((block, index) => {
        if (block.type === 'pre') {
          return <pre key={index} className='m-0 whitespace-pre-wrap rounded-lg bg-portal-soft px-3 py-2 font-plex-mono text-[0.9em]'>{block.text}</pre>
        }
        if (block.type === 'list') {
          const items = block.items.map((item, at) => <li key={at}><Inline nodes={item} /></li>)
          return block.ordered
            ? <ol key={index} start={block.start === 1 ? undefined : block.start} className='m-0 flex list-decimal flex-col gap-0.5 pl-5'>{items}</ol>
            : <ul key={index} className='m-0 flex list-disc flex-col gap-0.5 pl-5'>{items}</ul>
        }
        if (block.type === 'quote') {
          return <blockquote key={index} className='m-0 border-l-[3px] border-portal-ring pl-3 text-portal-muted'><Lines lines={block.lines} /></blockquote>
        }
        return <p key={index} className='m-0'><Lines lines={block.lines} /></p>
      })}
    </div>
  )
}

// Lines = «las líneas de un bloque», cada una en la suya
function Lines({ lines }: { lines: WaInline[][] }) {
  return lines.map((line, index) => (
    <Fragment key={index}>
      {index > 0 && <br />}
      <Inline nodes={line} />
    </Fragment>
  ))
}

// Inline = «los trozos de una línea», cada uno con su estilo
function Inline({ nodes }: { nodes: WaInline[] }) {
  return nodes.map((node, index) => {
    if (node.type === 'text') return <Fragment key={index}>{node.text}</Fragment>
    if (node.type === 'code') return <code key={index} className='rounded-[5px] bg-portal-soft px-1 py-px font-plex-mono text-[0.92em]'>{node.text}</code>
    if (node.type === 'bold') return <strong key={index} className='font-bold'><Inline nodes={node.children} /></strong>
    if (node.type === 'italic') return <em key={index}><Inline nodes={node.children} /></em>
    return <s key={index}><Inline nodes={node.children} /></s>
  })
}
