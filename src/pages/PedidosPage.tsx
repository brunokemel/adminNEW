import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '../api/admin'
import { Download, Eye, Filter, RefreshCw, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import type { HeaderContext } from '../components/AppShell'
import { DashboardSkeleton, EmptyState, ErrorState } from '../components/States'
import { usePedidosPage } from '../hooks/useInscricoes'
import type { DashboardFilters, Inscricao, PeriodPreset } from '../types/dashboard'
import { getDateRange } from '../utils/dates'
import { formatCurrency, formatDateTime, formatInteger } from '../utils/formatters'
import {
  formatRegistrationNumber,
  formatShirtSize,
  formatTeam,
  hasApiField,
  SHIRT_SIZES,
} from '../utils/participant'

interface OutletContext {
  setHeaderContext: (context: HeaderContext) => void
}

const text = (value: unknown, fallback = 'Sem dados') =>
  typeof value === 'string' && value.trim() ? value : fallback

function csvCell(value: unknown) {
  const raw = value === null || value === undefined ? '' : String(value)
  const safe = /^[\s]*[=+\-@]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replaceAll('"', '""')}"`
}

const ORDER_LABELS: Record<string, string> = {
  id: 'ID do pedido', codigoPedido: 'Código do pedido', nomeEvento: 'Evento', lote: 'Lote', status: 'Status', nomePessoa: 'Participante', cpf: 'CPF', contato: 'Contato', email: 'E-mail', distancia: 'Distância', valorIngresso: 'Valor da inscrição', total: 'Total', codigoCupom: 'Cupom', descontoCupom: 'Desconto', nomeNaCamisa: 'Nome na camisa', dataNascimento: 'Data de nascimento', corCamisa: 'Cor da camisa', equipe: 'Equipe', categoria: 'Categoria', numeroCamisa: 'Tamanho da camisa', numeroInscricao: 'Nº inscrição', idPagamento: 'ID do pagamento', idPreferencia: 'ID da preferência', referenciaExterna: 'Referência externa', criadoEm: 'Criado em', atualizadoEm: 'Atualizado em', comprovanteEnviadoEm: 'Comprovante enviado em', comprovanteReservadoEm: 'Comprovante reservado em', itens: 'Itens', pagamentos: 'Pagamentos', solicitacoesReembolso: 'Solicitações de reembolso',
}

const PAYMENT_CHECK_LABELS: Record<string, string> = {
  APROVADO: 'Pagamento aprovado', PENDENTE: 'Pagamento pendente no Mercado Pago',
  REJEITADO: 'Pagamento rejeitado', CANCELADO: 'Pagamento cancelado ou estornado',
  NAO_LOCALIZADO: 'Nenhum pagamento localizado para este pedido', ERRO: 'Falha ao consultar o Mercado Pago',
}

const PAYMENT_FIELDS = ['aprovadoEm', 'dataPagamento', 'dataPagamentoEstimada', 'pagamentoVerificadoEm', 'pagamentoSincronizadoEm', 'resultadoVerificacaoPagamento']

function ParticipantDetail({ inscricao, onClose }: { inscricao: Inscricao; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [code, setCode] = useState('')
  const [deletePhrase, setDeletePhrase] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const detail = useQuery({ queryKey: ['order-detail', inscricao.id], queryFn: () => adminApi.getOrderDetail(inscricao.id), staleTime: 0, refetchInterval: 5000, refetchIntervalInBackground: false })
  const order = detail.isError ? undefined : detail.data
  const verifyPayment = useMutation({
    mutationFn: () => adminApi.verifyOrderPayment(inscricao.id),
    onSuccess: async (data) => {
      queryClient.setQueryData(['order-detail', inscricao.id], data)
      await Promise.all(['pedidos-page', 'inscricoes', 'dashboard-summary', 'lot-status', 'monthly-balance', 'sales-evolution'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
    },
    onError: () => { void detail.refetch() },
  })
  const deleteOrder = useMutation({
    mutationFn: () => adminApi.deleteTestOrder(inscricao.id, {
      codigoPedido: code, nomeEvento: String(order?.nomeEvento ?? ''), lote: String(order?.lote ?? ''), confirmacao: confirmed ? 'EXCLUIR TESTE' : '', fraseConfirmacao: deletePhrase,
    }),
    onSuccess: async () => {
      await Promise.all(['pedidos-page', 'inscricoes', 'dashboard-summary', 'dashboard-events', 'lot-status', 'event-configuration', 'monthly-balance', 'sales-evolution'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
      onClose()
    },
  })
  const close = () => { if (!deleteOrder.isPending && !verifyPayment.isPending) onClose() }
  const contact = hasApiField(inscricao, 'contato')
    ? text(inscricao.contato, 'Não informado')
    : hasApiField(inscricao, 'telefone')
      ? text(inscricao.telefone, 'Não informado')
      : 'Sem dados'
  const paymentStatus = order?.status ? text(order.status) : hasApiField(inscricao, 'statusPagamento')
    ? text(inscricao.statusPagamento, 'Não informado')
    : text(inscricao.status)
  const total =
    hasApiField(inscricao, 'totalPago') && inscricao.totalPago !== null && inscricao.totalPago !== ''
      ? formatCurrency(Number(inscricao.totalPago))
      : hasApiField(inscricao, 'totalPago') ? 'Não informado' : 'Sem dados'
  const receipt = order && 'comprovanteEnviadoEm' in order ? (order.comprovanteEnviadoEm ? 'Enviado' : 'Não enviado') : hasApiField(inscricao, 'statusComprovante')
    ? text(inscricao.statusComprovante, 'Não informado')
    : hasApiField(inscricao, 'comprovanteEnviado')
      ? inscricao.comprovanteEnviado ? 'Enviado' : 'Não enviado'
      : 'Sem dados'

  const fields = [
    ['Entrega do kit', order?.kitEntregueEm ? `KIT APROVADO · ${new Date(String(order.kitEntregueEm)).toLocaleString('pt-BR')}` : 'Aguardando entrega'],
    ['Nome completo', text(inscricao.nome)],
    ['E-mail', text(inscricao.email)],
    ['Contato', contact],
    ['Equipe', formatTeam(inscricao)],
    ['Evento', text(inscricao.nomeEvento)],
    ['Distância', hasApiField(inscricao, 'distancia') ? text(inscricao.distancia, 'Não informada') : 'Sem dados'],
    ['Kit/lote', text(inscricao.lote)],
    ['Categoria', hasApiField(inscricao, 'categoria') ? text(inscricao.categoria, 'Não informada') : 'Sem dados'],
    ['Tamanho da camisa', formatShirtSize(inscricao)],
    ['Nº inscrição', order && 'numeroInscricao' in order
      ? formatRegistrationNumber({ ...inscricao, numeroInscricao: order.numeroInscricao == null ? null : String(order.numeroInscricao) })
      : formatRegistrationNumber(inscricao)],
    ['Status do pagamento', paymentStatus],
    ['Total pago', total],
    ['Pedido criado em', formatDateTime(inscricao.criadoEm)],
    ['Pagamento aprovado em', `${formatDateTime(text(order?.dataPagamento ?? inscricao.dataPagamento, ''))}${(order?.dataPagamentoEstimada ?? inscricao.dataPagamentoEstimada) ? ' (estimado)' : ''}`],
    ['Última consulta ao Mercado Pago', formatDateTime(text(order?.pagamentoVerificadoEm ?? inscricao.pagamentoVerificadoEm, ''))],
    ['Resultado da consulta', PAYMENT_CHECK_LABELS[text(order?.resultadoVerificacaoPagamento ?? inscricao.resultadoVerificacaoPagamento, '')] ?? 'Ainda não consultado'],
    ['Pagamento sincronizado em', formatDateTime(text(order?.pagamentoSincronizadoEm ?? inscricao.pagamentoSincronizadoEm, ''))],
    ['Status do comprovante enviado', receipt],
  ]

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={close}>
      <section className="participant-modal" role="dialog" aria-modal="true" aria-labelledby="participant-title" onMouseDown={(event) => event.stopPropagation()}>
        <header className="participant-modal__header">
          <div>
            <p className="eyebrow">Pedido #{inscricao.id}</p>
            <h2 id="participant-title">Dados do participante</h2>
            <p>Horários de Brasília</p>
          </div>
          <button className="icon-button" type="button" aria-label="Fechar detalhes" onClick={close} disabled={deleteOrder.isPending}><X size={19} /></button>
        </header>
        <dl className="participant-details">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {detail.isLoading && <p role="status">Carregando compra completa...</p>}
        {detail.isError && <ErrorState message="Não foi possível carregar a compra completa." onRetry={() => void detail.refetch()} />}
        <button className="button button--secondary" type="button" disabled={!order || verifyPayment.isPending || deleteOrder.isPending} onClick={() => verifyPayment.mutate()}><RefreshCw size={17} />{verifyPayment.isPending ? 'Consultando Mercado Pago...' : 'Consultar Mercado Pago'}</button>
        {verifyPayment.isError && <p className="form-error" role="alert">{verifyPayment.error.message}</p>}
        {order && <>
          <h3>Compra completa</h3>
          <dl className="participant-details">
            {Object.entries(order).filter(([key, value]) => !Array.isArray(value) && !PAYMENT_FIELDS.includes(key)).map(([key, value]) => <div key={key}><dt>{ORDER_LABELS[key] ?? key}</dt><dd>{value === null ? 'Não informado' : ['valorIngresso', 'total', 'descontoCupom'].includes(key) ? formatCurrency(Number(value)) : key.endsWith('Em') ? formatDateTime(String(value)) : String(value)}</dd></div>)}
          </dl>
          {['itens', 'pagamentos', 'solicitacoesReembolso'].map((key) => <details key={key}><summary>{ORDER_LABELS[key]} ({Array.isArray(order[key]) ? order[key].length : 0})</summary><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(order[key], null, 2)}</pre></details>)}
          <button className="button button--secondary" type="button" onClick={() => { setDeleteOpen(!deleteOpen); setCode(''); setDeletePhrase(''); setConfirmed(false); deleteOrder.reset() }} disabled={deleteOrder.isPending}>Excluir pedido de teste</button>
          {deleteOpen && <section aria-label="Confirmação de exclusão">
            <h3>Excluir permanentemente este pedido?</h3>
            <p><strong>{String(order.nomeEvento)} · {String(order.lote)} · Pedido {String(order.codigoPedido ?? '')}</strong></p>
            <p>Participante: {String(order.nomePessoa)} · {String(order.email ?? '')} · Total: {formatCurrency(Number(order.total))}</p>
            <p>Remove o pedido, itens, registros de pagamento e solicitações de reembolso vinculadas. Não estorna o pagamento no Mercado Pago.</p>
            <div className="field"><label htmlFor="delete-test-code">Digite o código do pedido para confirmar</label><input id="delete-test-code" value={code} onChange={(e) => setCode(e.target.value)} disabled={deleteOrder.isPending} autoComplete="off" /></div>
            <div className="field"><label htmlFor="delete-test-phrase">Digite exatamente excluir pedido para liberar a exclusão</label><input id="delete-test-phrase" value={deletePhrase} onChange={(e) => setDeletePhrase(e.target.value)} disabled={deleteOrder.isPending} autoComplete="off" spellCheck={false} autoCapitalize="none" /></div>
            <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={deleteOrder.isPending} />Confirmo que esta compra é um teste e quero excluí-la permanentemente.</label>
            {deleteOrder.isError && <p className="form-error" role="alert">{deleteOrder.error.message}</p>}
            <button className="button button--primary" type="button" disabled={deleteOrder.isPending || !confirmed || !order.codigoPedido || code !== order.codigoPedido || deletePhrase !== 'excluir pedido'} onClick={() => deleteOrder.mutate()}>{deleteOrder.isPending ? 'Excluindo...' : 'Confirmar exclusão do teste'}</button>
          </section>}
        </>}
      </section>
    </div>
  )
}

export function PedidosPage() {
  const { setHeaderContext } = useOutletContext<OutletContext>()
  const [searchParams] = useSearchParams()
  const [initialFilters] = useState<DashboardFilters>(() => {
    const range = getDateRange('month')
    const requestedStatus = searchParams.get('status')
    return {
      nomeEvento: searchParams.get('nomeEvento') ?? '',
      dataInicio: searchParams.get('dataInicio') ?? range.dataInicio,
      dataFim: searchParams.get('dataFim') ?? range.dataFim,
      status: requestedStatus === 'PENDENTE' || requestedStatus === 'APROVADO' || requestedStatus === 'REJEITADO' || requestedStatus === 'CANCELADO' ? requestedStatus : '',
      lote: searchParams.get('lote') ?? '',
      pagina: 1,
      limite: 20,
    }
  })
  const [searchTerm, setSearchTerm] = useState('')
  const [period, setPeriod] = useState<PeriodPreset>(searchParams.has('dataInicio') || searchParams.has('dataFim') ? 'custom' : 'month')
  const [eventName, setEventName] = useState(initialFilters.nomeEvento)
  const [startDate, setStartDate] = useState(initialFilters.dataInicio)
  const [endDate, setEndDate] = useState(initialFilters.dataFim)
  const [filterError, setFilterError] = useState('')
  const eventsQuery = useQuery({ queryKey: ['dashboard-events'], queryFn: adminApi.getEvents })
  const [filterTeam, setFilterTeam] = useState('')
  const [shirtSize, setShirtSize] = useState('')
  const [registrationSearch, setRegistrationSearch] = useState('')
  const [status, setStatus] = useState<DashboardFilters['status']>(initialFilters.status)
  const [lot, setLot] = useState(initialFilters.lote ?? '')
  const [limit, setLimit] = useState(20)
  const [selected, setSelected] = useState<Inscricao | null>(null)
  const [filters, setFilters] = useState<DashboardFilters>(initialFilters)
  const { data, isLoading, isFetching, error, refetch } = usePedidosPage(filters)
  const inscricoes = data?.inscricoes ?? []

  useEffect(() => {
    setSelected((current) => current
      ? data?.inscricoes.find((inscricao) => inscricao.id === current.id) ?? current
      : null)
  }, [data])

  useEffect(() => {
    setHeaderContext({ updatedAt: new Date().toISOString(), isFetching })
    return () => setHeaderContext({})
  }, [setHeaderContext, isFetching])

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setFilters((current) => ({
        ...current,
        busca: searchTerm.trim(),
        pagina: 1,
      }))
    }, 400)
    return () => window.clearTimeout(timeout)
  }, [searchTerm])

  function applyFilters() {
    if (startDate && endDate && endDate < startDate) {
      setFilterError('A data final deve ser igual ou posterior à inicial.')
      return
    }
    setFilterError('')
    setFilters((current) => ({
      ...current,
      nomeEvento: eventName,
      dataInicio: startDate,
      dataFim: endDate,
      equipe: filterTeam.trim(),
      numeroCamisa: shirtSize,
      numeroInscricao: registrationSearch.trim(),
      status,
      lote: lot,
      limite: limit,
      pagina: 1,
    }))
  }

  function exportCurrentPage() {
    const headers = [
      'Nome', 'E-mail', 'Contato', 'Evento', 'Distância', 'Kit/lote', 'Equipe',
      'Categoria', 'Tamanho da camisa', 'Nº inscrição', 'Status', 'Status do pagamento',
      'Total pago', 'Comprovante', 'Pedido criado em (Brasília)', 'Pagamento aprovado em (Brasília)', 'Data do pagamento estimada', 'Última consulta (Brasília)', 'Resultado da consulta',
    ]
    const rows = inscricoes.map((inscricao) => [
      inscricao.nome,
      inscricao.email,
      inscricao.contato ?? inscricao.telefone,
      inscricao.nomeEvento,
      inscricao.distancia,
      inscricao.lote,
      inscricao.equipe,
      inscricao.categoria,
      inscricao.numeroCamisa,
      inscricao.numeroInscricao,
      inscricao.status,
      inscricao.statusPagamento ?? inscricao.status,
      inscricao.totalPago,
      inscricao.statusComprovante ?? (inscricao.comprovanteEnviado ? 'Enviado' : ''),
      formatDateTime(inscricao.criadoEm),
      formatDateTime(inscricao.dataPagamento ?? undefined),
      inscricao.dataPagamentoEstimada ? 'Sim' : 'Não',
      formatDateTime(inscricao.pagamentoVerificadoEm ?? undefined),
      PAYMENT_CHECK_LABELS[inscricao.resultadoVerificacaoPagamento ?? ''] ?? 'Ainda não consultado',
    ])
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `pedidos-pagina-${data?.pagina ?? 1}-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <section className="page-heading"><div><p className="eyebrow">Inscrições</p><h1>Gerenciar pedidos</h1><p>Acompanhe inscrições, participantes, equipes e dados dos kits.</p></div></section>

      <section className="filter-panel" aria-label="Evento e período dos pedidos">
        <div className="field field--event">
          <label htmlFor="orders-event">Evento</label>
          <select id="orders-event" value={eventName} disabled={eventsQuery.isLoading} onChange={(event) => {
            setEventName(event.target.value)
            setLot('')
            setSelected(null)
            setFilters((current) => ({ ...current, nomeEvento: event.target.value, lote: '', pagina: 1 }))
          }}>
            <option value="">Todos os eventos</option>
            {(eventsQuery.data ?? []).map((event) => <option value={event.nomeEvento} key={event.nomeEvento}>{event.nomeEvento}</option>)}
          </select>
          {eventsQuery.isError && <button type="button" onClick={() => void eventsQuery.refetch()}>Recarregar eventos</button>}
        </div>
        <div className="field field--period">
          <span className="field__label">Período</span>
          <div className="segmented-control">
            {([['today', 'Hoje'], ['7days', '7 dias'], ['month', 'Mês atual'], ['custom', 'Personalizado']] as const).map(([value, label]) => <button type="button" key={value} className={period === value ? 'is-active' : ''} onClick={() => {
              setPeriod(value)
              if (value !== 'custom') { const range = getDateRange(value); setStartDate(range.dataInicio); setEndDate(range.dataFim) }
            }}>{label}</button>)}
          </div>
        </div>
        {period === 'custom' && <>
          <div className="field"><label htmlFor="orders-start">Data inicial</label><input id="orders-start" type="date" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} /></div>
          <div className="field"><label htmlFor="orders-end">Data final</label><input id="orders-end" type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} /></div>
        </>}
        <button className="button button--primary filter-panel__submit" type="button" onClick={applyFilters}><RefreshCw size={17} />Atualizar</button>
      </section>

      <section className="filter-panel orders-filters" aria-label="Filtros de pedidos">
        <div className="field"><label htmlFor="lot-filter">Kit/lote</label><input id="lot-filter" placeholder="Todos os lotes" value={lot} onChange={(e) => setLot(e.target.value)} /></div>
        <div className="field"><label htmlFor="search">Nome ou e-mail</label><div className="input-with-search"><Search size={18} /><input id="search" placeholder="Buscar participante..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} /></div></div>
        <div className="field"><label htmlFor="team-filter">Equipe</label><input id="team-filter" placeholder="Nome da equipe..." value={filterTeam} onChange={(e) => setFilterTeam(e.target.value)} /></div>
        <div className="field"><label htmlFor="shirt-filter">Tamanho da camisa</label><select id="shirt-filter" value={shirtSize} onChange={(e) => setShirtSize(e.target.value)}><option value="">Todos</option>{SHIRT_SIZES.map((size) => <option key={size}>{size}</option>)}</select></div>
        <div className="field"><label htmlFor="registration-filter">Nº inscrição</label><input id="registration-filter" inputMode="numeric" placeholder="Ex.: 0025" value={registrationSearch} onChange={(e) => setRegistrationSearch(e.target.value)} /></div>
        <div className="field"><label htmlFor="status-filter">Status</label><select id="status-filter" value={status} onChange={(e) => setStatus(e.target.value as DashboardFilters['status'])}><option value="">Todos</option><option value="PENDENTE">Pendente</option><option value="APROVADO">Aprovado</option><option value="REJEITADO">Rejeitado</option><option value="CANCELADO">Cancelado</option></select></div>
        <div className="field field--limit"><label htmlFor="limit-filter">Por página</label><select id="limit-filter" value={limit} onChange={(e) => setLimit(Number(e.target.value))}><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option></select></div>
        <button className="button button--primary" type="button" onClick={applyFilters} disabled={isLoading}><Filter size={17} />Filtrar</button>
        <button className="button button--secondary" type="button" aria-label="Atualizar pedidos" onClick={() => void refetch()} disabled={isFetching}><RefreshCw size={17} className={isFetching ? 'spin' : ''} /></button>
      </section>

      {filterError && <p className="form-error" role="alert">{filterError}</p>}
      {error && <ErrorState message={error instanceof Error ? error.message : 'Falha ao carregar pedidos.'} onRetry={() => void refetch()} />}
      {isLoading ? <DashboardSkeleton /> : inscricoes.length === 0 ? (
        <div className="panel"><EmptyState title="Nenhum pedido encontrado" description="Tente alterar os filtros ou a pesquisa." /></div>
      ) : (
        <section className="panel">
          <div className="panel__header"><div><h2>Pedidos ({formatInteger(data?.total ?? 0)})</h2><p>Página {data?.pagina ?? 1} de {data?.totalPaginas ?? 1} · exporta os {inscricoes.length} pedidos desta página</p></div><button className="button button--secondary" type="button" onClick={exportCurrentPage}><Download size={17} />Exportar CSV</button></div>
          <p>Horários de Brasília</p>
          <div className="table-wrap"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Evento</th><th>Kit/lote</th><th>Equipe</th><th>Tamanho da camisa</th><th>Nº inscrição</th><th>Status</th><th>Pedido criado</th><th>Pagamento aprovado</th><th aria-label="Ações" /></tr></thead>
            <tbody>{inscricoes.map((inscricao) => <tr key={inscricao.id}>
              <td data-label="Nome"><strong>{inscricao.nome || '—'}</strong></td><td data-label="E-mail">{inscricao.email || '—'}</td><td data-label="Evento">{inscricao.nomeEvento || '—'}</td><td data-label="Kit/lote">{inscricao.lote || '—'}</td>
              <td data-label="Equipe"><span className={`team-badge ${!inscricao.equipe ? 'team-badge--empty' : ''}`}>{inscricao.equipe || '—'}</span></td>
              <td data-label="Tamanho da camisa">{inscricao.numeroCamisa || '—'}</td><td data-label="Nº inscrição"><span className="registration-number">{inscricao.numeroInscricao ? formatRegistrationNumber(inscricao) : '—'}</span></td>
              <td data-label="Status"><span className={`status-badge status-badge--${inscricao.status}`}>{inscricao.status || '—'}</span></td><td data-label="Pedido criado">{formatDateTime(inscricao.criadoEm)}</td>
              <td data-label="Pagamento aprovado">{formatDateTime(inscricao.dataPagamento ?? undefined)}{inscricao.dataPagamentoEstimada && <small> (estimado)</small>}</td>
              <td data-label="Detalhes"><button className="icon-button" type="button" aria-label={`Ver pedido de ${inscricao.nome || 'participante'}`} onClick={() => setSelected(inscricao)}><Eye size={18} /></button></td>
            </tr>)}</tbody>
          </table></div>
          <div className="pagination">
            <button className="button button--secondary" type="button" disabled={isFetching || (data?.pagina ?? 1) <= 1} onClick={() => setFilters((current) => ({ ...current, pagina: Math.max(1, (current.pagina ?? 1) - 1) }))}>Página anterior</button>
            <span>{formatInteger(data?.total ?? 0)} registro{data?.total === 1 ? '' : 's'}</span>
            <button className="button button--secondary" type="button" disabled={isFetching || (data?.pagina ?? 1) >= (data?.totalPaginas ?? 1)} onClick={() => setFilters((current) => ({ ...current, pagina: (current.pagina ?? 1) + 1 }))}>Próxima página</button>
          </div>
        </section>
      )}
      {selected && <ParticipantDetail inscricao={selected} onClose={() => setSelected(null)} />}
    </>
  )
}
