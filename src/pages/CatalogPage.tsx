import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Eye, Plus, Save, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { catalogApi } from '../api/catalog'
import { CatalogCard } from '../catalog/CatalogCard'
import { CatalogPreviewDialog } from '../catalog/CatalogPreviewDialog'
import { CATEGORY_LABELS, catalogSlug, newCatalogConfig, newCatalogKit, newCatalogLot, validateCatalogConfig, type CatalogConfig, type CatalogEvent, type CatalogKit, type CatalogLot } from '../catalog/catalogRules'
import './CatalogPage.css'

type Editor = { event: CatalogEvent | null; config: CatalogConfig; baseline: string }
function newEditor(): Editor { const config = newCatalogConfig(); return { event: null, config, baseline: JSON.stringify(config) } }
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="catalog-editor__field"><span>{label}</span>{children}</label> }
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="catalog-editor__toggle"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />{label}</label>
}
const localDate = (value: string | null) => {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
const isoDate = (value: string) => value ? new Date(value).toISOString() : null
const size = (bytes: number) => `${(bytes / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB`

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedId = searchParams.get('evento')
  const client = useQueryClient()
  const query = useQuery({ queryKey: ['catalog-admin'], queryFn: () => catalogApi.list(), retry: false })
  const [editor, setEditor] = useState<Editor>(newEditor)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [mobile, setMobile] = useState(false)
  const [fullPreview, setFullPreview] = useState(false)
  const [previewHeight, setPreviewHeight] = useState(0)
  const previewCanvas = useRef<HTMLDivElement>(null)
  const [confirmation, setConfirmation] = useState<'publish' | 'unpublish' | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const { config, event } = editor
  const dirty = JSON.stringify(config) !== editor.baseline
  const locked = busy || Boolean(uploading)
  useEffect(() => {
    if (!dirty) return
    const handler = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])
  useEffect(() => { if (confirmation) dialog.current?.showModal(); else dialog.current?.close() }, [confirmation])
  useEffect(() => {
    if (!requestedId || !query.data || editor.event?.id === requestedId || dirty) return
    const selected = query.data.eventos.find(item => item.id === requestedId)
    if (!selected) { setError('Corrida não encontrada. Confira a lista de eventos ou a lixeira.'); return }
    setEditor({ event: selected, config: structuredClone(selected.config), baseline: JSON.stringify(selected.config) })
    setError(''); setNotice('')
  }, [requestedId, query.data, editor.event?.id, dirty])
  function openFullPreview() {
    setPreviewHeight(previewCanvas.current?.getBoundingClientRect().height ?? 0)
    setFullPreview(true)
  }
  function patch(changes: Partial<CatalogConfig>) { setEditor(current => ({ ...current, config: { ...current.config, ...changes } })); setNotice('') }
  function patchKit(id: string, changes: Partial<CatalogKit>) { patch({ kits: config.kits.map(k => k.id === id ? { ...k, ...changes } : k) }) }
  function patchLot(kit: CatalogKit, id: string, changes: Partial<CatalogLot>) { patchKit(kit.id, { lotes: kit.lotes.map(l => l.id === id ? { ...l, ...changes } : l) }) }
  function load(next: CatalogEvent | null) {
    if (dirty && !window.confirm('Há alterações não salvas. Deseja descartá-las e abrir outro cadastro?')) return
    setEditor(next ? { event: next, config: structuredClone(next.config), baseline: JSON.stringify(next.config) } : newEditor())
    setSearchParams(next ? { evento: next.id } : {}, { replace: true })
    setError(''); setNotice('')
  }
  async function acceptResult(result: CatalogEvent) {
    setEditor({ event: result, config: result.config, baseline: JSON.stringify(result.config) })
    setSearchParams({ evento: result.id }, { replace: true })
    await client.invalidateQueries({ queryKey: ['catalog-admin'] })
  }
  async function save() {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await catalogApi.save(validateCatalogConfig(config), event)
      await acceptResult(result)
      setNotice('Rascunho salvo. O card público só muda quando você publicar.')
    } catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível salvar.') }
    finally { setBusy(false) }
  }
  function reviewPublication() {
    setError(''); setNotice('')
    try { validateCatalogConfig(config, true); setConfirmation('publish') }
    catch (error) { setError(error instanceof Error ? error.message : 'Revise o cadastro.') }
  }
  async function confirm() {
    if (!confirmation) return
    setBusy(true); setError('')
    try {
      if (confirmation === 'publish') {
        const saved = await catalogApi.save(validateCatalogConfig(config, true), event)
        // Keep the successful draft/version if the following publication request fails.
        await acceptResult(saved)
        await acceptResult(await catalogApi.publish(saved, true))
        setNotice('Corrida publicada. O site exibirá o card após atualizar o catálogo.')
      } else if (event) {
        const unpublished = await catalogApi.publish(event, false)
        await client.invalidateQueries({ queryKey: ['catalog-admin'] })
        // Unpublishing must not discard unsaved edits in this editor.
        setEditor(current => ({ ...current, event: unpublished }))
        setNotice('Corrida retirada do catálogo público. Inscrições existentes permanecem registradas.')
      }
      setConfirmation(null)
    } catch (error) { setConfirmation(null); setError(error instanceof Error ? error.message : 'Não foi possível concluir.') }
    finally { setBusy(false) }
  }
  async function upload(files: FileList | null, target: 'images' | 'share' | 'documents') {
    if (!files?.length) return
    setError(''); setNotice('')
    const maximum = target === 'images' ? 3 - config.imagens.length : target === 'documents' ? 5 - config.documentos.length : 1
    if (files.length > maximum) { setError(`Você pode adicionar ${maximum} arquivo(s) nesta seleção.`); return }
    try {
      for (const file of Array.from(files)) {
        setUploading(file.name)
        const media = await catalogApi.upload(file)
        if ((target === 'documents') !== (media.mime === 'application/pdf')) throw new Error(target === 'documents' ? 'Selecione um documento PDF.' : 'Selecione uma imagem JPG, PNG ou WebP.')
        setEditor(current => ({ ...current, config: { ...current.config,
          ...(target === 'images' ? { imagens: [...current.config.imagens, { arquivo: media, ajuste: 'cover' as const, alt: '' }] }
            : target === 'share' ? { compartilhamento: media }
              : { documentos: [...current.config.documentos, { titulo: file.name.replace(/\.pdf$/i, ''), arquivo: media }] }),
        } }))
        setNotice(`Arquivo enviado: ${size(media.originalBytes)} → ${size(media.bytes)}. ${media.bytes < media.originalBytes ? 'Compressão sem perda.' : 'Original preservado: a conversão não reduziria o arquivo sem perda.'}`)
      }
    } catch (error) { setError(error instanceof Error ? error.message : 'Falha no upload.') }
    finally { setUploading('') }
  }
  function moveImage(index: number, step: number) {
    const images = [...config.imagens]
    const next = index + step
    if (next < 0 || next >= images.length) return
    const image = images[index]!
    images[index] = images[next]!
    images[next] = image
    patch({ imagens: images })
  }
  return <div className="catalog-admin">
    <section className="page-heading"><p className="eyebrow">Próximos eventos</p><h1>{event ? 'Editar corrida' : 'Publicar corrida'}</h1><p>Prepare o card, confira a inscrição e publique quando estiver pronto.</p><Link className="button button--secondary" to="/novo-evento" onClick={e => { if (dirty && !window.confirm('Há alterações não salvas. Deseja sair da edição e descartá-las?')) e.preventDefault() }}>Voltar para eventos</Link></section>
    <section className="panel catalog-editor__toolbar">
      <Field label="Cadastros do novo catálogo"><select value={event?.id ?? ''} disabled={locked || query.isLoading} onChange={e => load(query.data?.eventos.find(item => item.id === e.target.value) ?? null)}>
        <option value="">Nova corrida</option>{query.data?.eventos.map(item => <option key={item.id} value={item.id}>{item.config.nome} · {item.publicado ? 'Publicada' : 'Rascunho'}</option>)}
      </select></Field>
      <button type="button" className="button button--secondary" disabled={locked} onClick={() => load(null)}><Plus size={17} />Nova corrida</button>
      <span className="catalog-editor__state">{event?.publicado ? 'Versão pública disponível' : 'Rascunho'}{dirty ? ' · alterações não salvas' : ''}</span>
    </section>
    {query.isError && <div className="form-error" role="alert">{query.error instanceof Error ? query.error.message : 'Não foi possível carregar o catálogo.'} <button type="button" onClick={() => void query.refetch()}>Tentar novamente</button></div>}
    <div className="catalog-workspace">
      <fieldset className="catalog-editor" disabled={locked}>
        <section className="panel catalog-editor__section"><h2>Dados da corrida</h2>
          <div className="catalog-editor__grid">
            <Field label="Nome"><input value={config.nome} maxLength={160} onChange={e => patch({ nome: e.target.value, ...(!event?.publicadoEm && (!config.slug || config.slug === catalogSlug(config.nome)) ? { slug: catalogSlug(e.target.value) } : {}) })} /></Field>
            <Field label="Endereço do card"><input value={config.slug} maxLength={180} onChange={e => patch({ slug: e.target.value })} placeholder="minha-proxima-corrida" /><small>/corrida/{config.slug || 'endereco'}</small></Field>
            <Field label="Modalidade"><select value={config.modalidade} onChange={e => patch({ modalidade: e.target.value as CatalogConfig['modalidade'] })}><option value="PRESENCIAL">Presencial</option><option value="VIRTUAL">Virtual</option></select></Field>
            <Field label="Organizador"><input value={config.organizador} maxLength={160} onChange={e => patch({ organizador: e.target.value })} /></Field>
            <Field label="Equipe organizadora (opcional)"><input value={config.equipe} maxLength={160} onChange={e => patch({ equipe: e.target.value })} /></Field>
            <Field label="Local"><input value={config.local} maxLength={400} onChange={e => patch({ local: e.target.value })} /></Field>
            <Field label="Data da corrida"><input type="date" value={config.data} onChange={e => patch({ data: e.target.value })} /></Field>
            <Field label="Horário da corrida"><input type="time" value={config.hora} onChange={e => patch({ hora: e.target.value })} /></Field>
          </div>
          <Field label="Descrição"><textarea value={config.descricao} maxLength={6000} rows={6} onChange={e => patch({ descricao: e.target.value })} /><small>{config.descricao.length}/6000 caracteres. Quebras de linha aparecem no card.</small></Field>
          <Field label="Observações (opcional)"><textarea value={config.observacoes} maxLength={2000} rows={3} onChange={e => patch({ observacoes: e.target.value })} /><small>Avisos sobre kit, participação e outras informações para o participante.</small></Field>
        </section>
        <section className="panel catalog-editor__section"><h2>Como o participante escolhe os KM</h2>
          <Field label="Regra de distância"><select value={config.distancia.modo} onChange={e => patch({ distancia: { ...config.distancia, modo: e.target.value as CatalogConfig['distancia']['modo'] } })}><option value="FIXA">Distância fixa pelo admin</option><option value="LISTA">Participante escolhe entre opções</option><option value="LIVRE">Participante informa a distância</option></select></Field>
          {config.distancia.modo === 'FIXA' && <Field label="Distância fixa em km"><input type="number" min="0.001" max="1000000" step="0.001" value={config.distancia.fixaKm} onChange={e => patch({ distancia: { ...config.distancia, fixaKm: Number(e.target.value) } })} /></Field>}
          {config.distancia.modo === 'LISTA' && <>
            <div className="catalog-editor__km-options">{config.distancia.opcoesKm.map((km, index) => <div key={index}><Field label={`Opção ${index + 1} (km)`}><input type="number" min="0.001" max="1000000" step="0.001" value={km} onChange={e => patch({ distancia: { ...config.distancia, opcoesKm: config.distancia.opcoesKm.map((value, i) => i === index ? Number(e.target.value) : value) } })} /></Field><button type="button" className="icon-button" aria-label={`Remover distância ${index + 1}`} onClick={() => patch({ distancia: { ...config.distancia, opcoesKm: config.distancia.opcoesKm.filter((_, i) => i !== index) } })}><Trash2 size={16} /></button></div>)}</div>
            <button type="button" className="button button--secondary" disabled={config.distancia.opcoesKm.length >= 30} onClick={() => patch({ distancia: { ...config.distancia, opcoesKm: [...config.distancia.opcoesKm, 1] } })}>Adicionar distância</button>
            <Toggle label="Permitir outro percurso informado pelo participante" checked={config.distancia.permitirOutra} onChange={value => patch({ distancia: { ...config.distancia, permitirOutra: value } })} />
          </>}
          {(config.distancia.modo === 'LIVRE' || (config.distancia.modo === 'LISTA' && config.distancia.permitirOutra)) && <div className="catalog-editor__grid">
            <Field label="Mínimo em km"><input type="number" step="0.001" min="0.001" value={config.distancia.minimoKm} onChange={e => patch({ distancia: { ...config.distancia, minimoKm: Number(e.target.value) } })} /></Field>
            <Field label="Máximo em km"><input type="number" step="0.001" min="0.001" value={config.distancia.maximoKm} onChange={e => patch({ distancia: { ...config.distancia, maximoKm: Number(e.target.value) } })} /></Field>
          </div>}
        </section>
        <section className="panel catalog-editor__section"><h2>Imagens e regulamento</h2><p>A primeira imagem é a capa. JPG, PNG ou WebP, até 5 MB e 12 megapixels. Compressão sem perda no upload.</p>
          <label className="catalog-editor__upload"><Upload size={18} />Adicionar imagens ({config.imagens.length}/3)<input aria-label="Adicionar imagens" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={locked || config.imagens.length >= 3} onChange={e => { void upload(e.target.files, 'images'); e.target.value = '' }} /></label>
          {config.imagens.map((image, index) => <div className="catalog-editor__media" key={`${image.arquivo.id}-${index}`}>
            <img src={image.arquivo.url} alt={image.alt || image.arquivo.nome} />
            <div><strong>{index === 0 ? 'Capa' : `Galeria ${index + 1}`} · {image.arquivo.nome}</strong><small>{size(image.arquivo.bytes)}</small>
              <Field label="Texto alternativo"><input maxLength={200} value={image.alt} onChange={e => patch({ imagens: config.imagens.map((value, i) => i === index ? { ...value, alt: e.target.value } : value) })} /></Field>
              <Field label="Encaixe"><select value={image.ajuste} onChange={e => patch({ imagens: config.imagens.map((value, i) => i === index ? { ...value, ajuste: e.target.value as 'cover' | 'contain' } : value) })}><option value="cover">Preencher e recortar</option><option value="contain">Mostrar imagem inteira</option></select></Field>
              <div className="catalog-editor__actions"><button type="button" className="icon-button" aria-label={`Subir imagem ${index + 1}`} disabled={index === 0} onClick={() => moveImage(index, -1)}><ArrowUp size={16} /></button><button type="button" className="icon-button" aria-label={`Descer imagem ${index + 1}`} disabled={index === config.imagens.length - 1} onClick={() => moveImage(index, 1)}><ArrowDown size={16} /></button><button type="button" className="icon-button" aria-label={`Remover imagem ${index + 1}`} onClick={() => patch({ imagens: config.imagens.filter((_, i) => i !== index) })}><Trash2 size={16} /></button></div>
            </div>
          </div>)}
          <label className="catalog-editor__upload">Imagem de compartilhamento (opcional)<input aria-label="Imagem de compartilhamento" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { void upload(e.target.files, 'share'); e.target.value = '' }} /></label>
          {config.compartilhamento && <div className="catalog-editor__media"><img src={config.compartilhamento.url} alt="Compartilhamento" /><div><strong>{config.compartilhamento.nome}</strong><small>{size(config.compartilhamento.bytes)}</small><button type="button" className="button button--secondary" onClick={() => patch({ compartilhamento: null })}>Remover</button></div></div>}
          <label className="catalog-editor__upload">Adicionar regulamento PDF ({config.documentos.length}/5)<input aria-label="Adicionar regulamento PDF" type="file" accept="application/pdf" multiple disabled={config.documentos.length >= 5} onChange={e => { void upload(e.target.files, 'documents'); e.target.value = '' }} /></label>
          {config.documentos.map((doc, index) => <div className="catalog-editor__document" key={`${doc.arquivo.id}-${index}`}><Field label="Título do documento"><input maxLength={160} value={doc.titulo} onChange={e => patch({ documentos: config.documentos.map((value, i) => i === index ? { ...value, titulo: e.target.value } : value) })} /><a href={doc.arquivo.url} target="_blank" rel="noopener noreferrer">Conferir PDF · {size(doc.arquivo.bytes)}</a></Field><button type="button" className="icon-button" aria-label={`Remover documento ${index + 1}`} onClick={() => patch({ documentos: config.documentos.filter((_, i) => i !== index) })}><Trash2 size={16} /></button></div>)}
        </section>
        <section className="panel catalog-editor__section"><h2>Kits, lotes e preços</h2>
          <h3>Grupos de vagas por categoria</h3>
          <p>Categorias vinculadas ao mesmo grupo dividem um único limite, inclusive entre kits e lotes diferentes.</p>
          {config.gruposVagas.map((group, index) => <div className="catalog-editor__document" key={group.id}>
            <Field label={`Nome do grupo ${index + 1}`}><input maxLength={100} value={group.nome} onChange={e => patch({ gruposVagas: config.gruposVagas.map(g => g.id === group.id ? { ...g, nome: e.target.value } : g) })} /></Field>
            <Field label="Vagas compartilhadas"><input type="number" min="1" max="2147483647" step="1" value={group.capacidade} onChange={e => patch({ gruposVagas: config.gruposVagas.map(g => g.id === group.id ? { ...g, capacidade: Number(e.target.value) } : g) })} /></Field>
            <button type="button" className="icon-button" aria-label={`Remover grupo ${index + 1}`} disabled={config.kits.some(k => k.lotes.some(l => l.precos.some(p => p.grupoVagas === group.id)))} title="Desvincule as categorias antes de remover o grupo" onClick={() => patch({ gruposVagas: config.gruposVagas.filter(g => g.id !== group.id) })}><Trash2 size={16} /></button>
          </div>)}
          <button type="button" className="button button--secondary" disabled={config.gruposVagas.length >= 30} onClick={() => patch({ gruposVagas: [...config.gruposVagas, { id: `catalogo-grupo-${crypto.randomUUID()}`, nome: `Grupo ${config.gruposVagas.length + 1}`, capacidade: 30 }] })}>Adicionar grupo de categorias</button>
          <Toggle label="Compartilhar limite de vagas entre todos os kits e lotes" checked={config.capacidadeCompartilhada !== null} onChange={checked => patch({ capacidadeCompartilhada: checked ? 100 : null })} />
          {config.capacidadeCompartilhada !== null && <Field label="Limite total de inscrições"><input type="number" min="1" max="2147483647" step="1" value={config.capacidadeCompartilhada} onChange={e => patch({ capacidadeCompartilhada: Number(e.target.value) })} /></Field>}
          {config.kits.map((kit, index) => <div className="catalog-editor__kit" key={kit.id}>
            <div className="catalog-editor__section-heading"><h3>Kit {index + 1}</h3><button type="button" className="icon-button" aria-label={`Remover kit ${index + 1}`} disabled={config.kits.length <= 1 || Boolean(event?.publicadoEm && event.config.kits.some(k => k.id === kit.id))} onClick={() => patch({ kits: config.kits.filter(k => k.id !== kit.id) })}><Trash2 size={16} /></button></div>
            <div className="catalog-editor__grid"><Field label="Nome do kit"><input maxLength={100} value={kit.nome} onChange={e => patchKit(kit.id, { nome: e.target.value })} /></Field><Field label="Taxa de serviço (R$)"><input type="number" min="0" max="10000" step="0.01" value={kit.taxaServico} onChange={e => patchKit(kit.id, { taxaServico: Number(e.target.value) })} /></Field></div>
            <Toggle label="Este kit inclui camisa" checked={kit.incluiCamisa} onChange={value => patchKit(kit.id, { incluiCamisa: value })} />
            {kit.incluiCamisa && <><Field label="Tamanhos separados por ponto e vírgula"><input key={`${kit.id}-sizes`} defaultValue={kit.tamanhos.join('; ')} onBlur={e => patchKit(kit.id, { tamanhos: [...new Set(e.target.value.split(';').map(s => s.trim()).filter(Boolean))] })} /></Field>
              {kit.cores.map((color, ci) => <div className="catalog-editor__color" key={ci}><Field label={`Cor ${ci + 1}`}><input value={color.nome} maxLength={50} onChange={e => patchKit(kit.id, { cores: kit.cores.map((c, i) => i === ci ? { ...c, nome: e.target.value } : c) })} /></Field><input type="color" aria-label={`Tom da cor ${ci + 1}`} value={color.cor} onChange={e => patchKit(kit.id, { cores: kit.cores.map((c, i) => i === ci ? { ...c, cor: e.target.value } : c) })} /><button type="button" className="icon-button" aria-label={`Remover cor ${ci + 1}`} onClick={() => patchKit(kit.id, { cores: kit.cores.filter((_, i) => i !== ci) })}><Trash2 size={16} /></button></div>)}
              <button type="button" className="button button--secondary" disabled={kit.cores.length >= 15} onClick={() => patchKit(kit.id, { cores: [...kit.cores, { nome: 'Nova cor', cor: '#ffffff' }] })}>Adicionar cor</button></>}
            {kit.lotes.map((lot, li) => <div className="catalog-editor__lot" key={lot.id}>
              <div className="catalog-editor__section-heading"><h4>Lote {li + 1}</h4><button type="button" className="icon-button" aria-label={`Remover lote ${li + 1} do kit ${index + 1}`} disabled={kit.lotes.length <= 1 || Boolean(event?.publicadoEm && event.config.kits.some(k => k.lotes.some(l => l.id === lot.id)))} onClick={() => patchKit(kit.id, { lotes: kit.lotes.filter(l => l.id !== lot.id) })}><Trash2 size={16} /></button></div>
              <div className="catalog-editor__grid"><Field label="Nome do lote"><input maxLength={100} value={lot.nome} onChange={e => patchLot(kit, lot.id, { nome: e.target.value })} /></Field><Field label="Vagas no lote"><input type="number" min="1" max="2147483647" step="1" value={lot.capacidade} onChange={e => patchLot(kit, lot.id, { capacidade: Number(e.target.value) })} /></Field><Field label="Início das vendas"><input type="datetime-local" value={localDate(lot.inicio)} onChange={e => patchLot(kit, lot.id, { inicio: isoDate(e.target.value) })} /></Field><Field label="Fim das vendas"><input type="datetime-local" value={localDate(lot.fim)} onChange={e => patchLot(kit, lot.id, { fim: isoDate(e.target.value) })} /></Field></div>
              <Toggle label="Lote ativo" checked={lot.ativo} onChange={value => patchLot(kit, lot.id, { ativo: value })} />
              <div className="catalog-editor__prices">{lot.precos.map((price, pi) => <div key={price.categoria}>
                <div className="catalog-editor__price-heading"><Toggle label={CATEGORY_LABELS[price.categoria]} checked={price.ativo} onChange={value => patchLot(kit, lot.id, { precos: lot.precos.map((p, i) => i === pi ? { ...p, ativo: value } : p) })} /><Field label="Preço em R$"><input type="number" min="0" max="100000" step="0.01" disabled={!price.ativo} value={price.valor} onChange={e => patchLot(kit, lot.id, { precos: lot.precos.map((p, i) => i === pi ? { ...p, valor: Number(e.target.value) } : p) })} /></Field></div>
                <Field label={`Regra de vagas · ${CATEGORY_LABELS[price.categoria]}`}><select disabled={!price.ativo} value={price.grupoVagas ?? (price.limiteVagas !== null ? 'individual' : 'lote')} onChange={e => patchLot(kit, lot.id, { precos: lot.precos.map((p, i) => i === pi ? { ...p, limiteVagas: e.target.value === 'individual' ? lot.capacidade : null, grupoVagas: !['lote', 'individual'].includes(e.target.value) ? e.target.value : null } : p) })}>
                  <option value="lote">Usar apenas as vagas do lote</option><option value="individual">Limite próprio desta categoria neste lote</option>{config.gruposVagas.map(group => <option key={group.id} value={group.id}>Grupo: {group.nome} · {group.capacidade} vagas</option>)}
                </select></Field>
                {price.limiteVagas !== null && <Field label={`Vagas próprias · ${CATEGORY_LABELS[price.categoria]}`}><input disabled={!price.ativo} type="number" min="1" max="2147483647" step="1" value={price.limiteVagas} onChange={e => patchLot(kit, lot.id, { precos: lot.precos.map((p, i) => i === pi ? { ...p, limiteVagas: Number(e.target.value) } : p) })} /></Field>}
              </div>)}</div>
            </div>)}
            <button type="button" className="button button--secondary" disabled={kit.lotes.length >= 20} onClick={() => patchKit(kit.id, { lotes: [...kit.lotes, { ...newCatalogLot(), nome: `${kit.lotes.length + 1}º lote` }] })}>Adicionar lote</button>
          </div>)}
          <button type="button" className="button button--secondary" disabled={config.kits.length >= 12} onClick={() => patch({ kits: [...config.kits, { ...newCatalogKit(), nome: `Kit ${config.kits.length + 1}` }] })}><Plus size={16} />Adicionar kit</button>
          <small>Datas de venda no fuso {Intl.DateTimeFormat().resolvedOptions().timeZone}. Após publicar, preserve nomes e desative lotes que não serão mais usados.</small>
        </section>
      </fieldset>
      <aside className="catalog-preview"><div className="catalog-preview__heading"><div><p className="eyebrow">Pré-visualização</p><h2>Seu próximo card</h2></div><div className="catalog-preview__actions"><button type="button" className="button button--secondary" aria-pressed={mobile} onClick={() => setMobile(value => !value)}>{mobile ? 'Celular · 320 px' : 'Desktop'}</button><button type="button" className="button button--secondary" onClick={openFullPreview}><Eye size={18} aria-hidden="true" />Ver card completo</button></div></div><div ref={previewCanvas} className={`catalog-preview__canvas ${mobile ? 'catalog-preview__canvas--mobile' : ''}`} style={fullPreview ? { minHeight: previewHeight } : undefined}>{fullPreview ? <p className="catalog-preview__detached">Prévia aberta em tela cheia.</p> : <CatalogCard config={config} preview />}</div><p>Confira imagens, opções e formulário. A prévia não cria inscrições.</p></aside>
    </div>
    <div className="catalog-editor__footer">
      <div aria-live="polite">{uploading && <p>Enviando e otimizando {uploading}…</p>}{error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}</div>
      <div className="catalog-editor__actions"><button type="button" className="button button--secondary" disabled={locked} onClick={() => void save()}><Save size={17} />{busy ? 'Processando…' : 'Salvar rascunho'}</button>{event?.publicado && <button type="button" className="button button--secondary" disabled={locked} onClick={() => setConfirmation('unpublish')}>Retirar do site</button>}<button type="button" className="button button--primary" disabled={locked || query.isError} onClick={reviewPublication}>Revisar e publicar</button></div>
    </div>
    <CatalogPreviewDialog open={fullPreview} config={config} mobile={mobile} onClose={() => setFullPreview(false)} />
    <dialog ref={dialog} className="catalog-confirm" onCancel={e => { if (busy) e.preventDefault(); else setConfirmation(null) }}>
      <h2>{confirmation === 'unpublish' ? 'Retirar esta corrida do site?' : 'Publicar esta corrida?'}</h2><p><strong>{config.nome}</strong></p><p>{confirmation === 'unpublish' ? 'O card sairá do catálogo e novas compras serão bloqueadas. As inscrições existentes serão preservadas.' : 'O conteúdo, os kits e as regras desta prévia ficarão disponíveis no site. Confira o cadastro antes de confirmar.'}</p>
      <div className="catalog-editor__actions"><button type="button" className="button button--secondary" disabled={busy} onClick={() => setConfirmation(null)}>Voltar</button><button type="button" className="button button--primary" disabled={busy} onClick={() => void confirm()}>{busy ? 'Processando…' : confirmation === 'unpublish' ? 'Retirar do site' : 'Confirmar publicação'}</button></div>
    </dialog>
  </div>
}
