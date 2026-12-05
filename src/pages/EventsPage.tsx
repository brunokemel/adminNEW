import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Pencil, Plus, Power, RotateCcw, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { adminApi } from '../api/admin'
import { catalogApi } from '../api/catalog'
import { CatalogPreviewDialog } from '../catalog/CatalogPreviewDialog'
import { catalogSlug, distanceLabel, type CatalogEvent } from '../catalog/catalogRules'
import { confirmCatalogRemoval } from '../catalog/eventManagementRules'
import { formatDateTime } from '../utils/formatters'
import './EventsPage.css'

type Mode = 'catalog' | 'trash' | 'legacy'
type Action = { kind: 'remove' | 'unpublish' | 'restore'; event: CatalogEvent }
export function EventsPage() {
  const client = useQueryClient()
  const [mode, setMode] = useState<Mode>('catalog')
  const [search, setSearch] = useState('')
  const [preview, setPreview] = useState<CatalogEvent | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const query = useQuery({ queryKey: [mode === 'trash' ? 'catalog-trash' : 'catalog-admin'], queryFn: () => catalogApi.list(mode === 'trash'), enabled: mode !== 'legacy', retry: false })
  const legacy = useQuery({ queryKey: ['legacy-event-list'], queryFn: adminApi.getEventConfiguration, enabled: mode === 'legacy', retry: false })
  const events = (query.data?.eventos ?? []).filter(event => catalogSlug(event.config.nome).includes(catalogSlug(search)))
  const legacyEvents = useMemo(() => {
    const groups = new Map<string, { nome: string; distancias: Set<string>; lotes: number }>()
    for (const lot of legacy.data?.lotes ?? []) {
      if (lot.id.startsWith('catalogo-lote-')) continue
      const current = groups.get(lot.nomeEvento) ?? { nome: lot.nomeEvento, distancias: new Set<string>(), lotes: 0 }
      current.distancias.add(lot.distancia); current.lotes++
      groups.set(lot.nomeEvento, current)
    }
    return [...groups.values()].filter(event => catalogSlug(event.nome).includes(catalogSlug(search)))
  }, [legacy.data, search])
  useEffect(() => { if (action) dialog.current?.showModal(); else dialog.current?.close() }, [action])
  function ask(kind: Action['kind'], event: CatalogEvent) { setConfirmation(''); setError(''); setNotice(''); setAction({ kind, event }) }
  async function confirm(event: FormEvent) {
    event.preventDefault()
    if (!action || busy) return
    setBusy(true); setError('')
    try {
      if (action.kind === 'remove') {
        confirmCatalogRemoval(action.event.config.nome, confirmation)
        await catalogApi.remove(action.event, confirmation)
        setNotice('Corrida excluída e enviada à lixeira. Inscrições preservadas.')
      } else if (action.kind === 'unpublish') {
        await catalogApi.publish(action.event, false)
        setNotice('Corrida retirada do site. O cadastro e as inscrições foram preservados.')
      } else {
        await catalogApi.restore(action.event)
        setNotice('Corrida restaurada fora do site. Abra a edição para revisar e publicar novamente.')
      }
      setAction(null)
      await Promise.all([
        client.invalidateQueries({ queryKey: ['catalog-admin'] }),
        client.invalidateQueries({ queryKey: ['catalog-trash'] }),
        client.invalidateQueries({ queryKey: ['event-configuration'] }),
      ])
    } catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível concluir a ação.') }
    finally { setBusy(false) }
  }
  const activeQuery = mode === 'legacy' ? legacy : query
  return <div className="events-manager">
    <section className="events-manager__heading"><div><p className="eyebrow">Gerenciar</p><h1>Eventos</h1><p>Visualize os cards, atualize o conteúdo e controle o que aparece no site.</p></div><Link className="button button--primary" to="/publicar-corrida"><Plus size={18} />Nova corrida</Link></section>
    <section className="panel events-manager__toolbar"><div className="events-manager__tabs" aria-label="Filtrar eventos">{([['catalog', 'Eventos'], ['trash', 'Lixeira'], ['legacy', 'Cadastros fixos']] as const).map(([value, label]) => <button type="button" key={value} className={`button ${mode === value ? 'button--primary' : 'button--secondary'}`} aria-pressed={mode === value} disabled={busy} onClick={() => { setMode(value); setError(''); setNotice('') }}>{label}</button>)}</div><label className="events-manager__search"><Search size={18} /><input aria-label="Pesquisar eventos" value={search} onChange={event => setSearch(event.target.value)} placeholder="Pesquisar pelo nome" /></label></section>
    {notice && <p className="form-success" role="status">{notice}</p>}
    {error && !action && <p className="form-error" role="alert">{error}</p>}
    {activeQuery.isLoading ? <p>Carregando eventos…</p> : activeQuery.isError ? <div className="form-error" role="alert">{activeQuery.error instanceof Error ? activeQuery.error.message : 'Não foi possível carregar os eventos.'} <button type="button" onClick={() => void activeQuery.refetch()}>Tentar novamente</button></div> : mode === 'legacy' ? <>
      <p>Estes eventos usam cards fixos. A publicação e o conteúdo atuais permanecem preservados.</p>
      {legacyEvents.length ? <div className="events-manager__grid">{legacyEvents.map(event => <article className="panel events-manager__item" key={event.nome}><div className="events-manager__body"><span className="events-manager__badge">Cadastro fixo</span><h2>{event.nome}</h2><p>{[...event.distancias].join(' · ')} · {event.lotes} lote(s)</p><Link className="button button--secondary" to="/eventos/lotes">Consultar e ajustar lotes</Link></div></article>)}</div> : <p>Nenhum cadastro fixo encontrado.</p>}
    </> : events.length ? <>
      <p className="events-manager__hint">A prévia mostra o rascunho salvo. Alterações só aparecem no site após uma nova publicação.</p>
      <div className="events-manager__grid">{events.map(event => <article className="panel events-manager__item" key={event.id}>
        {event.config.imagens[0] ? <img className="events-manager__image" src={event.config.imagens[0].arquivo.url} alt={event.config.imagens[0].alt || event.config.nome} style={{ objectFit: event.config.imagens[0].ajuste }} /> : <div className="events-manager__placeholder">Sem imagem</div>}
        <div className="events-manager__body"><span className={`events-manager__badge ${event.publicado ? 'events-manager__badge--published' : ''}`}>{mode === 'trash' ? 'Na lixeira' : event.publicado ? 'Publicado' : event.publicadoEm ? 'Fora do site' : 'Rascunho'}</span><h2>{event.config.nome}</h2><p className="events-manager__description">{event.config.descricao || 'Descrição ainda não cadastrada.'}</p><p>{distanceLabel(event.config)} · {event.config.kits.length} kit(s) · {event.config.kits.reduce((total, kit) => total + kit.lotes.length, 0)} lote(s)</p><small>Atualizado em {formatDateTime(event.atualizadoEm)}</small>
          <div className="events-manager__actions"><button type="button" className="button button--secondary" onClick={() => setPreview(event)}><Eye size={17} />Visualizar</button>{mode === 'trash' ? <button type="button" className="button button--secondary" disabled={busy} onClick={() => ask('restore', event)}><RotateCcw size={17} />Restaurar</button> : <><Link className="button button--secondary" to={`/publicar-corrida?evento=${encodeURIComponent(event.id)}`}><Pencil size={17} />Editar card</Link>{event.publicado && <button type="button" className="button button--secondary" disabled={busy} onClick={() => ask('unpublish', event)}><Power size={17} />Retirar do site</button>}<button type="button" className="button button--secondary events-manager__delete" disabled={busy} onClick={() => ask('remove', event)}><Trash2 size={17} />Excluir</button></>}</div>
        </div>
      </article>)}</div>
    </> : <section className="panel events-manager__empty"><h2>{mode === 'trash' ? 'Lixeira vazia' : search ? 'Nenhum evento encontrado' : 'Nenhuma corrida no novo catálogo'}</h2><p>{mode === 'trash' ? 'Corridas excluídas aparecerão aqui e poderão ser restauradas.' : 'Crie uma corrida ou consulte os cadastros fixos.'}</p></section>}
    <CatalogPreviewDialog open={Boolean(preview)} config={preview?.config ?? null} onClose={() => setPreview(null)} backLabel="Voltar para eventos" />
    <dialog ref={dialog} className="events-manager__dialog" aria-labelledby="events-action-title" onCancel={event => { if (busy) event.preventDefault(); else setAction(null) }}>
      <form onSubmit={event => void confirm(event)}><h2 id="events-action-title">{action?.kind === 'remove' ? 'Excluir esta corrida?' : action?.kind === 'restore' ? 'Restaurar esta corrida?' : 'Retirar esta corrida do site?'}</h2><p><strong>{action?.event.config.nome}</strong></p><p>{action?.kind === 'remove' ? 'O card sairá do site e o cadastro irá para a lixeira. As inscrições serão preservadas.' : action?.kind === 'restore' ? 'O cadastro voltará à lista de eventos, fora do site. Revise a edição antes de publicar novamente.' : 'O card sairá do site e novas compras serão bloqueadas. O cadastro e as inscrições serão preservados.'}</p>
        {action?.kind === 'remove' && <label>Digite <strong>{action.event.config.nome}</strong> para confirmar<input aria-label="Nome da corrida para confirmar exclusão" autoComplete="off" spellCheck={false} value={confirmation} onChange={event => setConfirmation(event.target.value)} disabled={busy} /></label>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="events-manager__actions"><button type="button" className="button button--secondary" disabled={busy} onClick={() => setAction(null)}>Cancelar</button><button type="submit" className={`button ${action?.kind === 'remove' ? 'events-manager__danger' : 'button--primary'}`} disabled={busy || (action?.kind === 'remove' && confirmation.trim() !== action.event.config.nome.trim())}>{busy ? 'Processando…' : action?.kind === 'remove' ? 'Confirmar exclusão' : action?.kind === 'restore' ? 'Restaurar cadastro' : 'Retirar do site'}</button></div>
      </form>
    </dialog>
  </div>
}
