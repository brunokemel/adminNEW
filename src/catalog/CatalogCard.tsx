'use client'

import { useState, type FormEvent } from 'react'
import { CATEGORY_LABELS, distanceLabel, resolveCatalogDistance, catalogQuotaAvailability, type CatalogCategory, type CatalogConfig } from './catalogRules'
import './catalogCard.css'

export type CatalogLotStatus = {
  id: string; disponivel: boolean; vagasReservaveis: number; vagasRestantes: number
  motivoIndisponibilidade?: string; precos: Array<{ categoria: string; valor: number; vagasDisponiveis?: number | null }>
}
export type CatalogPurchase = {
  kitId: string; distanciaPersonalizada: string; categoria: CatalogCategory; cupom?: string
  nomePessoa: string; email: string; cpf: string; contato: string; dataNascimento: string
  nomeNaCamisa: string; corCamisa: string; numeroCamisa: string; equipe: string
}
export type CatalogQuote = { total: number; codigoCupom: string; descontoCupom: number }
type Props = {
  config: CatalogConfig; preview?: boolean; statuses?: CatalogLotStatus[] | null
  onCheckout?: (purchase: CatalogPurchase) => Promise<void>
  onQuote?: (kitId: string, categoria: CatalogCategory, cupom: string) => Promise<CatalogQuote>
}
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function CatalogCard({ config, preview = false, statuses = null, onCheckout, onQuote }: Props) {
  const [kitId, setKitId] = useState(config.kits[0]?.id ?? '')
  const kit = config.kits.find(k => k.id === kitId) ?? config.kits[0]
  const [lotId, setLotId] = useState(kit?.lotes[0]?.id ?? '')
  const lot = kit?.lotes.find(l => l.id === lotId) ?? kit?.lotes.find(l => l.ativo) ?? kit?.lotes[0]
  const status = statuses?.find(s => s.id === lot?.id)
  const prices = preview ? lot?.precos.filter(p => p.ativo) ?? [] : status?.precos ?? []
  const [category, setCategory] = useState<CatalogCategory>('MASCULINO')
  const selectedCategory = prices.some(p => p.categoria === category) ? category : prices[0]?.categoria as CatalogCategory | undefined
  const price = prices.find(p => p.categoria === selectedCategory)?.valor
  const [imageIndex, setImageIndex] = useState(0)
  const image = config.imagens[imageIndex % Math.max(1, config.imagens.length)]
  const [distance, setDistance] = useState('')
  const [customDistance, setCustomDistance] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [coupon, setCoupon] = useState('')
  const [quote, setQuote] = useState<(CatalogQuote & { scope: string }) | null>(null)
  const scope = `${lot?.id}:${selectedCategory}:${coupon.trim().toUpperCase()}`
  const validQuote = quote?.scope === scope ? quote : null
  if (!kit || !lot) return <article className="catalog-card">Adicione um kit e um lote para visualizar.</article>
  const previewQuotas = preview ? catalogQuotaAvailability(config, []) : []
  const categorySlots = (category: string) => preview ? previewQuotas.find(q => q.loteId === lot.id && q.categoria === category)?.vagasDisponiveis : status?.precos.find(p => p.categoria === category)?.vagasDisponiveis
  const selectedSlots = selectedCategory ? categorySlots(selectedCategory) : undefined
  const selectedRule = lot.precos.find(p => p.categoria === selectedCategory)
  const needsQuota = selectedRule && (selectedRule.limiteVagas !== null || selectedRule.grupoVagas !== null)
  const available = preview ? lot.ativo : Boolean(status?.disponivel && status.vagasReservaveis > 0 && (!needsQuota || (selectedSlots !== undefined && selectedSlots !== null && selectedSlots > 0)))
  const total = validQuote?.total ?? (price === undefined ? null : price + kit.taxaServico)

  async function applyCoupon() {
    if (preview || !onQuote || !lot || !selectedCategory || !coupon.trim()) return
    setBusy(true); setError('')
    try { setQuote({ ...await onQuote(lot.id, selectedCategory, coupon.trim()), scope }) }
    catch (error) { setQuote(null); setError(error instanceof Error ? error.message : 'Não foi possível validar o cupom.') }
    finally { setBusy(false) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (preview || !onCheckout || !kit || !lot || !selectedCategory || busy) return
    setError('')
    try {
      const distanceValue = config.distancia.modo === 'FIXA' ? undefined : distance === 'outro' || config.distancia.modo === 'LIVRE' ? customDistance : distance
      const chosenDistance = resolveCatalogDistance(config, distanceValue)
      if (!available) throw new Error('Este lote não está disponível. Atualize a página.')
      if (coupon.trim() && !validQuote) throw new Error('Aplique o cupom antes de continuar.')
      const form = new FormData(event.currentTarget)
      const text = (field: string) => String(form.get(field) ?? '').trim()
      if (text('email').toLowerCase() !== text('confirmEmail').toLowerCase()) throw new Error('Os e-mails não coincidem.')
      const cpf = text('cpf').replace(/\D/g, '')
      const contato = text('contato').replace(/\D/g, '')
      if (cpf.length !== 11 || contato.length < 10 || contato.length > 11) throw new Error('Confira CPF e telefone com DDD.')
      const birth = text('dataNascimento')
      if (birth > new Date().toISOString().slice(0, 10)) throw new Error('A data de nascimento não pode estar no futuro.')
      setBusy(true)
      await onCheckout({ kitId: lot.id, distanciaPersonalizada: chosenDistance, categoria: selectedCategory,
        nomePessoa: text('nome'), email: text('email'), cpf, contato, dataNascimento: birth,
        nomeNaCamisa: text('nome').split(/\s+/)[0] ?? '',
        corCamisa: kit.incluiCamisa ? text('corCamisa') : 'NAO SE APLICA',
        numeroCamisa: kit.incluiCamisa ? text('numeroCamisa') : '', equipe: text('equipe'),
        ...(validQuote ? { cupom: validQuote.codigoCupom } : {}) })
    } catch (error) { setError(error instanceof Error ? error.message : 'Falha ao iniciar pagamento.') }
    finally { setBusy(false) }
  }
  return (
    <article className="catalog-card" id={`corrida-${config.slug}`}>
      {preview && <span className="catalog-card__preview">Prévia</span>}
      <div className="catalog-card__distance">{distanceLabel(config)}</div>
      {image ? <div className="catalog-card__banner">
        <img src={image.arquivo.url} alt={image.alt || config.nome} style={{ objectFit: image.ajuste }} />
        {config.imagens.length > 1 && <div className="catalog-card__gallery">
          <button type="button" aria-label="Imagem anterior" onClick={() => setImageIndex(i => (i - 1 + config.imagens.length) % config.imagens.length)}>‹</button>
          <span>{imageIndex % config.imagens.length + 1} / {config.imagens.length}</span>
          <button type="button" aria-label="Próxima imagem" onClick={() => setImageIndex(i => i + 1)}>›</button>
        </div>}
      </div> : <div className="catalog-card__placeholder">Envie a imagem do card</div>}
      <h3>{config.nome || 'Nome da corrida'}</h3>
      <p className="catalog-card__description">{config.descricao || 'A descrição da corrida aparecerá aqui.'}</p>
      {config.observacoes && <div className="catalog-card__notes"><strong>Observações</strong><p>{config.observacoes}</p></div>}
      <div className="catalog-card__details">
        <strong>{config.modalidade === 'VIRTUAL' ? 'Corrida virtual' : 'Corrida presencial'}</strong>
        {config.local && <span>{config.local}</span>}
        {(config.data || config.hora) && <span>{config.data.split('-').reverse().join('/')}{config.hora && ` às ${config.hora}`}</span>}
        {config.organizador && <span>Organização: {config.organizador}</span>}
        {config.equipe && <span>Equipe: {config.equipe}</span>}
      </div>
      <div className="catalog-card__choices">
        <label>Kit<select value={kit.id} onChange={e => { setKitId(e.target.value); setError(''); setQuote(null) }} disabled={busy}>
          {config.kits.map(k => <option key={k.id} value={k.id}>{k.nome || 'Kit sem nome'}</option>)}
        </select></label>
        <label>Lote<select value={lot.id} onChange={e => { setLotId(e.target.value); setError('') }} disabled={busy}>
          {kit.lotes.map(l => <option key={l.id} value={l.id}>{l.nome || 'Lote sem nome'}{!l.ativo ? ' (inativo)' : ''}</option>)}
        </select></label>
        <label>Categoria<select value={selectedCategory ?? ''} disabled={busy || !prices.length} onChange={e => setCategory(e.target.value as CatalogCategory)}>
          {!prices.length && <option value="">Sem preços disponíveis</option>}
          {prices.map(p => <option key={p.categoria} value={p.categoria}>{CATEGORY_LABELS[p.categoria as CatalogCategory] ?? p.categoria}{categorySlots(p.categoria) !== null && categorySlots(p.categoria) !== undefined ? ` · ${categorySlots(p.categoria)} vagas` : ''}</option>)}
        </select></label>
        {config.distancia.modo === 'FIXA' ? <p className="catalog-card__hint">Percurso fixo de {config.distancia.fixaKm} km.</p> : <>
          {config.distancia.modo === 'LISTA' && <label>Qual distância você quer correr?<select value={distance} onChange={e => setDistance(e.target.value)} disabled={busy}>
            <option value="">Selecione a distância</option>
            {config.distancia.opcoesKm.map(km => <option key={km} value={km}>{km} km</option>)}
            {config.distancia.permitirOutra && <option value="outro">Outro percurso</option>}
          </select></label>}
          {(config.distancia.modo === 'LIVRE' || distance === 'outro') && <label>Distância em km<input type="number" inputMode="decimal" step="0.001" min={config.distancia.minimoKm} max={config.distancia.maximoKm} value={customDistance} onChange={e => setCustomDistance(e.target.value)} disabled={busy} placeholder={`${config.distancia.minimoKm} a ${config.distancia.maximoKm} km`} /></label>}
        </>}
      </div>
      <p className="catalog-card__hint">{preview ? `${lot.capacidade} vagas no lote` : status ? `${status.vagasReservaveis} vagas disponíveis` : 'Consultando disponibilidade…'}</p>
      {needsQuota && <p className="catalog-card__hint">{selectedSlots ?? '…'} vagas {selectedRule?.grupoVagas ? `compartilhadas no grupo ${config.gruposVagas.find(group => group.id === selectedRule.grupoVagas)?.nome ?? ''}` : 'para esta categoria neste lote'}.</p>}
      <div className="catalog-card__price">{total === null ? 'Preço indisponível' : money(total)}<small> / inscrição</small></div>
      <p className="catalog-card__hint">{kit.taxaServico > 0 ? `Inclui ${money(kit.taxaServico)} de taxa.` : 'Sem taxa de serviço.'} {kit.incluiCamisa ? 'Inclui camisa.' : 'Não inclui camisa.'}</p>
      {!showForm ? <button type="button" className="catalog-card__action" disabled={!preview && (!available || total === null)} onClick={() => setShowForm(true)}>{preview ? 'Prévia da inscrição' : available ? 'Inscrever-se' : status?.motivoIndisponibilidade || 'Inscrição indisponível'}</button> : (
        <form className="catalog-card__form" onSubmit={submit}>
          <label>Nome completo<input name="nome" autoComplete="name" required maxLength={160} disabled={busy || preview} /></label>
          <label>E-mail<input name="email" type="email" autoComplete="email" required maxLength={200} disabled={busy || preview} /></label>
          <label>Confirme o e-mail<input name="confirmEmail" type="email" required disabled={busy || preview} /></label>
          <label>CPF<input name="cpf" inputMode="numeric" required maxLength={14} disabled={busy || preview} /></label>
          <label>Telefone com DDD<input name="contato" type="tel" autoComplete="tel" required maxLength={16} disabled={busy || preview} /></label>
          <label>Data de nascimento<input name="dataNascimento" type="date" required max={new Date().toISOString().slice(0, 10)} disabled={busy || preview} /></label>
          <label>Equipe (opcional)<input name="equipe" maxLength={160} disabled={busy || preview} /></label>
          {kit.incluiCamisa && <>
            <label>Tamanho da camisa<select name="numeroCamisa" required disabled={busy || preview}>{kit.tamanhos.map(s => <option key={s}>{s}</option>)}</select></label>
            <label>Cor da camisa<select name="corCamisa" required disabled={busy || preview}>{kit.cores.map(c => <option key={c.cor} value={c.nome}>{c.nome}</option>)}</select></label>
          </>}
          <label>Cupom (opcional)<input value={coupon} onChange={e => setCoupon(e.target.value)} maxLength={40} disabled={busy || preview} /></label>
          {coupon.trim() && <button type="button" className="catalog-card__secondary" disabled={busy || preview} onClick={() => void applyCoupon()}>{validQuote ? `Desconto aplicado: ${money(validQuote.descontoCupom)}` : 'Aplicar cupom'}</button>}
          <p className="catalog-card__hint">Confira kit, distância e total antes de continuar. O pagamento abre no Mercado Pago.</p>
          {error && <p className="catalog-card__error" role="alert">{error}</p>}
          <button type="submit" className="catalog-card__action" disabled={busy || preview || !available}>{preview ? 'Pagamento desativado na prévia' : busy ? 'Processando…' : `Ir para pagamento${total === null ? '' : ` · ${money(total)}`}`}</button>
          <button type="button" className="catalog-card__secondary" disabled={busy} onClick={() => setShowForm(false)}>Voltar ao card</button>
        </form>
      )}
      {config.documentos.length > 0 && <div className="catalog-card__documents">{config.documentos.map(doc => <a key={doc.arquivo.id} href={doc.arquivo.url} target="_blank" rel="noopener noreferrer">{doc.titulo} ↗</a>)}</div>}
    </article>
  )
}
