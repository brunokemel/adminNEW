import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, FileText, PackageCheck, RefreshCw, Search, X } from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { adminApi } from '../api/admin'
import type { HeaderContext } from '../components/AppShell'
import { EmptyState, ErrorState } from '../components/States'
import type { Inscricao, InscricoesResponse } from '../types/dashboard'
import { formatCurrency, formatDateTime } from '../utils/formatters'
import { formatRegistrationNumber, formatShirtSize, formatTeam } from '../utils/participant'
import './KitDeliveryPage.css'
import { KitOrderManagement } from '../components/KitOrderManagement'
import { kitDeliveryPayload } from '../utils/kitDelivery'

const searchOptions = {
  cpf: { label: 'CPF', placeholder: '000.000.000-00', type: 'text', hint: 'Informe os 11 dígitos, com ou sem pontuação.' },
  dataNascimento: { label: 'Data de nascimento', placeholder: '', type: 'date', hint: 'Informe a data de nascimento completa.' },
  email: { label: 'E-mail', placeholder: 'participante@exemplo.com', type: 'email', hint: 'Informe o e-mail usado na inscrição.' },
  nomeAproximado: { label: 'Nome aproximado', placeholder: 'Ex.: Maria Souza', type: 'text', hint: 'Digite parte do nome. A busca aceita acentos diferentes e pequenos erros de digitação.' },
} as const
type SearchMode = keyof typeof searchOptions
type KitSearch = { mode: SearchMode; value: string; nomeEvento: string }

function ReceiptPreview({ order, onClose }: { order: Inscricao; onClose: () => void }) {
  const receipt = useQuery({ queryKey: ['kit-receipt', order.id], queryFn: () => adminApi.getOrderReceipt(order.id), retry: false })
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!receipt.data) return
    const objectUrl = URL.createObjectURL(receipt.data)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [receipt.data])
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="participant-modal kit-receipt" role="dialog" aria-modal="true" aria-labelledby="kit-receipt-title" onMouseDown={(event) => event.stopPropagation()}>
        <header className="participant-modal__header">
          <div><h2 id="kit-receipt-title">Comprovante de inscrição</h2><p>{order.nome} · {order.nomeEvento}</p></div>
          <button type="button" className="icon-button" aria-label="Fechar comprovante" onClick={onClose} autoFocus><X size={20} /></button>
        </header>
        {receipt.isPending && <p role="status">Carregando comprovante...</p>}
        {receipt.isError && <ErrorState message={receipt.error.message} onRetry={() => void receipt.refetch()} />}
        {url && <><a className="button button--secondary" href={url} download={`comprovante-${order.numeroInscricao ?? order.id}.pdf`}>Baixar comprovante</a><iframe title={`Comprovante de ${order.nome}`} src={url} /></>}
      </section>
    </div>
  )
}

export function KitDeliveryPage() {
  const queryClient = useQueryClient()
  const { setHeaderContext } = useOutletContext<{ setHeaderContext: (context: HeaderContext) => void }>()
  const [searchMode, setSearchMode] = useState<SearchMode>('cpf')
  const [searchValue, setSearchValue] = useState('')
  const [eventName, setEventName] = useState('')
  const [search, setSearch] = useState<KitSearch | null>(null)
  const [page, setPage] = useState(1)
  const [formError, setFormError] = useState('')
  const [confirmId, setConfirmId] = useState<string | number | null>(null)
  const [confirmVersion, setConfirmVersion] = useState<string | undefined>()
  const [receiptOrder, setReceiptOrder] = useState<Inscricao | null>(null)
  const [management, setManagement] = useState<{ order: Inscricao; mode: 'edit' | 'transfer' } | null>(null)
  const [managementMessage, setManagementMessage] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const events = useQuery({ queryKey: ['kit-delivery-events'], queryFn: adminApi.getKitDeliveryEvents })
  const testEvent = events.data?.find((event) => event.nomeEvento === eventName && event.somentePainel)
  const orders = useQuery({
    queryKey: ['kit-delivery', search, page],
    queryFn: () => adminApi.getInscricoes({ nomeEvento: search!.nomeEvento, [search!.mode]: search!.value, dataInicio: '', dataFim: '', pagina: page, limite: 20 }),
    enabled: search !== null,
    staleTime: 0,
    refetchInterval: 3000,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    refetchIntervalInBackground: false,
    retry: false,
  })
  const delivery = useMutation({
    mutationFn: adminApi.confirmKitDelivery,
    onSuccess: (result) => {
      setConfirmId(null)
      queryClient.setQueriesData<InscricoesResponse>({ queryKey: ['kit-delivery'] }, (current) => current ? {
        ...current,
        inscricoes: current.inscricoes.map((order) => String(order.id) === result.id ? { ...order, kitEntregueEm: result.kitEntregueEm } : order),
      } : current)
    },
    onSettled: async () => {
      await Promise.all(['kit-delivery', 'order-detail', 'pedidos-page', 'inscricoes'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
    },
  })
  const resetTest = useMutation({
    mutationFn: adminApi.resetKitDeliveryTest,
    onSuccess: async () => {
      setConfirmReset(false)
      setConfirmId(null)
      delivery.reset()
      await queryClient.invalidateQueries({ queryKey: ['kit-delivery'] })
    },
  })

  useEffect(() => {
    setHeaderContext({ updatedAt: orders.dataUpdatedAt ? new Date(orders.dataUpdatedAt).toISOString() : undefined, isFetching: orders.isFetching })
    return () => setHeaderContext({})
  }, [setHeaderContext, orders.dataUpdatedAt, orders.isFetching])

  function clearSearch() {
    setSearch(null)
    setConfirmId(null)
    setReceiptOrder(null)
    setFormError('')
    setManagementMessage('')
    setConfirmReset(false)
    resetTest.reset()
    delivery.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (testEvent && searchMode !== 'cpf') { setFormError('O evento interno permite somente consulta por CPF fictício.'); return }
    const value = searchMode === 'cpf' ? searchValue.replace(/\D/g, '') : searchValue.trim()
    if (searchMode === 'cpf' && value.length !== 11) {
      setFormError('Informe os 11 dígitos do CPF.')
      return
    }
    if (!value || (searchMode === 'nomeAproximado' && value.replace(/[^\p{L}\p{N}]/gu, '').length < 3)) {
      setFormError(searchMode === 'nomeAproximado' ? 'Informe pelo menos 3 letras do nome.' : `Informe ${searchOptions[searchMode].label.toLowerCase()}.`)
      return
    }
    setFormError('')
    setConfirmId(null)
    delivery.reset()
    setPage(1)
    const next = { mode: searchMode, value, nomeEvento: eventName }
    if (search?.mode === next.mode && search.value === next.value && search.nomeEvento === next.nomeEvento && page === 1) void orders.refetch()
    else setSearch(next)
  }

  const rows = orders.data?.inscricoes ?? []
  const testExamples = testEvent?.exemplosTeste ?? (testEvent?.cpfsTeste?.[0] ? [{ cpf: testEvent.cpfsTeste[0], status: 'APROVADO' }] : [])
  return (
    <>
      <section className="page-heading kit-page-heading">
        <div><h1>Entrega de kits</h1><p>Consulta por CPF, nascimento, e-mail ou nome aproximado · Atualização a cada 3 segundos.</p></div>
      </section>
      <form className="filter-panel kit-search" onSubmit={submit}>
        <div className="field kit-search-type">
          <label htmlFor="kit-search-type">Pesquisar por</label>
          <select id="kit-search-type" value={searchMode} disabled={delivery.isPending} onChange={(event) => { setSearchMode(event.target.value as SearchMode); setSearchValue(''); clearSearch() }}>
            {(Object.keys(searchOptions) as SearchMode[]).map((mode) => <option key={mode} value={mode}>{searchOptions[mode].label}</option>)}
          </select>
        </div>
        <div className="field field--event"><label htmlFor="kit-search-value">{searchOptions[searchMode].label}</label><input key={searchMode} id="kit-search-value" type={searchOptions[searchMode].type} inputMode={searchMode === 'cpf' ? 'numeric' : undefined} autoComplete="off" placeholder={searchOptions[searchMode].placeholder} maxLength={searchMode === 'cpf' ? 14 : searchMode === 'nomeAproximado' ? 120 : 254} required aria-describedby="kit-search-hint" value={searchValue} disabled={delivery.isPending} onChange={(event) => { setSearchValue(searchMode === 'cpf' ? event.target.value.replace(/[^\d.-]/g, '') : event.target.value); clearSearch() }} /></div>
        <div className="field field--event"><label htmlFor="kit-event">Evento</label><select id="kit-event" value={eventName} disabled={delivery.isPending} onChange={(event) => { setEventName(event.target.value); clearSearch() }}><option value="">Todos os eventos</option>{events.data?.map((event) => <option key={event.nomeEvento} value={event.nomeEvento}>{event.nomeEvento}</option>)}</select></div>
        <button className="button button--primary" disabled={delivery.isPending || resetTest.isPending || orders.isFetching}><Search size={18} />{orders.isFetching ? 'Consultando...' : 'Pesquisar'}</button>
        <p id="kit-search-hint" className="kit-search-hint">{searchOptions[searchMode].hint}</p>
      </form>
      {events.isError && <p className="form-error" role="alert">Não foi possível carregar a lista de eventos. A pesquisa continua disponível.</p>}
      {testEvent && <section className="panel kit-test-panel" aria-label="Evento interno de teste">
        <h2>Evento interno de teste</h2>
        <p>{testEvent.totalParticipantesTeste ?? testEvent.cpfsTeste?.length} participantes fictícios para testar entregas entre mesas. CPFs de {testEvent.cpfsTeste?.[0]} a {testEvent.cpfsTeste?.at(-1)}.</p>
        {testEvent.origemTeste && <p>Base: {testEvent.origemTeste}{testEvent.copiaTesteEm ? ` · Cópia de ${formatDateTime(testEvent.copiaTesteEm)}` : ''}. Kits, distâncias e status reproduzem a corrida; nomes e CPFs são fictícios.</p>}
        <p>Sem cobrança ou comprovantes. Escolha um exemplo para conferir a entrega ou o bloqueio pelo status.</p>
        <div className="kit-delivery-actions">
          {testExamples.map((example) => <button key={example.status} type="button" className="button button--secondary" disabled={delivery.isPending || resetTest.isPending} onClick={() => {
            clearSearch(); setSearchMode('cpf'); setSearchValue(example.cpf); setPage(1); setSearch({ mode: 'cpf', value: example.cpf, nomeEvento: eventName })
          }}>CPF {example.cpf} · {example.status.toLowerCase()}</button>)}
          <button type="button" className="button button--secondary" disabled={delivery.isPending || resetTest.isPending} onClick={() => { resetTest.reset(); setConfirmReset(true) }}>Reiniciar entregas de teste</button>
        </div>
        {confirmReset && <div className="kit-delivery-confirm">
          <p>Reiniciar as entregas fictícias em todas as mesas?</p>
          <div className="kit-delivery-actions"><button type="button" className="button button--primary" disabled={resetTest.isPending} onClick={() => resetTest.mutate()}>{resetTest.isPending ? 'Reiniciando...' : 'Confirmar reinício'}</button><button type="button" className="button button--secondary" disabled={resetTest.isPending} onClick={() => setConfirmReset(false)}>Cancelar</button></div>
        </div>}
        {resetTest.isError && <p className="form-error" role="alert">{resetTest.error.message}</p>}
        {resetTest.isSuccess && <p className="form-success" role="status">{resetTest.data.message}</p>}
      </section>}
      {formError && <p className="form-error" role="alert">{formError}</p>}
      {managementMessage && <p className="form-success" role="status">{managementMessage}</p>}
      {delivery.isError && <p className="form-error" role="alert">{delivery.error.message}</p>}
      {delivery.isSuccess && <p className="form-success" role="status"><CheckCircle2 size={18} />{delivery.data.message}</p>}
      {!search && <EmptyState title="Consulte um participante" description="Escolha CPF, data de nascimento, e-mail ou nome aproximado. A busca considera todas as datas de compra." />}
      {search && orders.isPending && <p role="status">Buscando inscrições...</p>}
      {search && orders.isError && <ErrorState message={orders.error.message} onRetry={() => void orders.refetch()} />}
      {search && !orders.isError && orders.data && <>
        <div className="kit-results-heading"><p>{orders.data.total} inscrição(ões) encontrada(s)</p><button className="button button--secondary" type="button" disabled={orders.isFetching || delivery.isPending} onClick={() => void orders.refetch()}><RefreshCw size={16} />Atualizar</button></div>
        {!rows.length && <EmptyState title="Nenhuma inscrição encontrada" description="Confira os dados da pesquisa e o evento selecionado." />}
        <div className="kit-delivery-list">
          {rows.map((order) => {
            const delivered = Boolean(order.kitEntregueEm)
            const eligible = order.status === 'APROVADO' && !delivered
            return <article className="panel kit-delivery-card" key={order.id}>
              <header className="panel__header"><div><p className="eyebrow">Inscrição {formatRegistrationNumber(order)}</p><h2>{order.nome}</h2><p>{order.nomeEvento}</p></div><span className={`status-badge status-badge--${delivered ? 'APROVADO' : 'PENDENTE'}`}>{delivered ? 'KIT APROVADO' : 'AGUARDANDO ENTREGA'}</span></header>
              <div className="kit-delivery-actions">
                {eligible && !order.somenteTeste && <><button type="button" className="button button--secondary" disabled={delivery.isPending} onClick={() => { setConfirmId(null); setManagementMessage(''); setManagement({ order, mode: 'edit' }) }}>Editar dados do kit</button><button type="button" className="button button--secondary" disabled={delivery.isPending} onClick={() => { setConfirmId(null); setManagementMessage(''); setManagement({ order, mode: 'transfer' }) }}>Repassar inscrição</button></>}
                <button type="button" className="button button--secondary" disabled={order.somenteTeste || order.status !== 'APROVADO' || !order.numeroInscricao} onClick={() => setReceiptOrder(order)}><FileText size={17} />Ver comprovante</button>
                {eligible && confirmId !== order.id && <button type="button" className="button button--primary" disabled={delivery.isPending || resetTest.isPending || orders.isFetching} onClick={() => { delivery.reset(); setConfirmVersion(order.atualizadoEm); setConfirmId(order.id) }}><PackageCheck size={18} />Aprovar entrega</button>}
                {delivered && <p className="kit-delivery-done"><CheckCircle2 size={18} />Entregue em {formatDateTime(order.kitEntregueEm!)}</p>}
              </div>
              {!delivered && order.status !== 'APROVADO' && <p className="form-error">Entrega bloqueada: pagamento {order.status.toLowerCase()}.</p>}
              {eligible && confirmId === order.id && <section className="kit-delivery-confirm" aria-label="Confirmar entrega">
                <h3>Confirmar entrega para {order.nome}?</h3><p>{order.nomeEvento} · {order.lote} · Camisa {formatShirtSize(order)}. Confirme após entregar o kit ao participante.</p>
                <div className="kit-delivery-actions"><button type="button" className="button button--primary" disabled={delivery.isPending || resetTest.isPending || orders.isFetching || (!order.somenteTeste && (!confirmVersion || confirmVersion !== order.atualizadoEm))} onClick={() => delivery.mutate(kitDeliveryPayload(order, confirmVersion))}>{delivery.isPending ? 'Registrando...' : 'Confirmar entrega'}</button><button type="button" className="button button--secondary" disabled={delivery.isPending} onClick={() => setConfirmId(null)}>Cancelar</button></div>
                {!order.somenteTeste && !order.atualizadoEm && <p className="form-error">Atualize a API para confirmar a entrega com conferência do titular.</p>}
                {confirmVersion && confirmVersion !== order.atualizadoEm && <p className="form-error">Os dados foram alterados. Cancele e confira o titular novamente.</p>}
              </section>}
              <dl className="participant-details kit-delivery-summary">
                {[
                  ['CPF', order.cpf ?? (search.mode === 'cpf' ? search.value : 'Não informado')], ['Kit / lote', order.lote],
                  ['E-mail', String(order.email || 'Não informado')], ['Data de nascimento', String(order.dataNascimento || 'Não informada').replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')],
                  ['Camisa', formatShirtSize(order)], ['Cor da camisa', order.corCamisa || 'Não informada'],
                  ['Distância', order.distancia ?? 'Não informada'], ['Equipe', formatTeam(order)],
                  ['Pagamento', order.status], ['Total pago', formatCurrency(Number(order.totalPago))],
                ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
              <details className="kit-delivery-details">
                <summary>Detalhes da inscrição e itens</summary>
                <dl className="participant-details kit-delivery-summary">
                  {[
                    ['Código do pedido', String(order.codigoPedido ?? 'Não informado')],
                    ['Nome na camisa', order.nomeNaCamisa || 'Não informado'],
                    ['Comprovante por e-mail', order.statusComprovante ?? 'Não informado'],
                    ['Entrega registrada', order.kitEntregueEm ? formatDateTime(order.kitEntregueEm) : 'Ainda não entregue'],
                  ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                </dl>
                {!!order.itens?.length && <div className="kit-delivery-items"><h3>Itens da compra</h3><ul>{order.itens.map((item) => <li key={item.id}>{item.quantidade} × {item.titulo}</li>)}</ul></div>}
              </details>
            </article>
          })}
        </div>
        {orders.data.totalPaginas > 1 && <nav className="kit-pagination" aria-label="Páginas de inscrições"><button className="button button--secondary" type="button" disabled={page <= 1 || orders.isFetching || delivery.isPending} onClick={() => { setConfirmId(null); setPage(page - 1) }}>Anterior</button><span>Página {page} de {orders.data.totalPaginas}</span><button className="button button--secondary" type="button" disabled={page >= orders.data.totalPaginas || orders.isFetching || delivery.isPending} onClick={() => { setConfirmId(null); setPage(page + 1) }}>Próxima</button></nav>}
      </>}
      {receiptOrder && <ReceiptPreview key={receiptOrder.id} order={receiptOrder} onClose={() => setReceiptOrder(null)} />}
      {management && <KitOrderManagement key={`${management.order.id}-${management.mode}`} {...management} onClose={() => setManagement(null)} onSaved={async (message) => {
        setManagementMessage(message)
        setReceiptOrder(null)
        queryClient.removeQueries({ queryKey: ['kit-receipt', management.order.id] })
        await Promise.all(['kit-delivery', 'order-detail', 'pedidos-page', 'inscricoes', 'dashboard-summary', 'evento-equipas'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
      }} />}
    </>
  )
}
