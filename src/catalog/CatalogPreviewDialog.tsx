import { ArrowLeft } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { CatalogCard } from './CatalogCard'
import type { CatalogConfig } from './catalogRules'
import './catalogPreviewDialog.css'

export function CatalogPreviewDialog({ open, config, onClose, mobile = false, backLabel = 'Voltar para edição' }: {
  open: boolean; config: CatalogConfig | null; onClose: () => void; mobile?: boolean; backLabel?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    const modal = dialog.current
    document.body.style.overflow = 'hidden'
    modal?.showModal()
    content.current?.scrollTo(0, 0)
    return () => { modal?.close(); document.body.style.overflow = previousOverflow }
  }, [open])
  return <dialog ref={dialog} className="catalog-full-preview" aria-labelledby={titleId} onCancel={onClose}>
    <header className="catalog-full-preview__header"><div><p className="eyebrow">Pré-visualização</p><h2 id={titleId}>{config?.nome || 'Card da corrida'}</h2><p>Role para conferir todo o card e a inscrição.</p></div><button type="button" className="button button--secondary" onClick={onClose}><ArrowLeft size={18} aria-hidden="true" />{backLabel}</button></header>
    <div ref={content} className="catalog-full-preview__content"><div className={`catalog-full-preview__card ${mobile ? 'catalog-full-preview__card--mobile' : ''}`}>{open && config && <CatalogCard config={config} preview />}<button type="button" className="button button--secondary catalog-full-preview__back" onClick={onClose}><ArrowLeft size={18} aria-hidden="true" />{backLabel}</button></div></div>
  </dialog>
}
