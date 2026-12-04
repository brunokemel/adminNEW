import { useQuery } from '@tanstack/react-query'
import { Banknote, CalendarDays, RefreshCw, Ticket } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { adminApi } from '../api/admin'
import { apiFetch } from '../api/http'
import type { HeaderContext } from '../components/AppShell'
import { MetricCard } from '../components/MetricCard'
import { EmptyState, ErrorState, FullPageLoader } from '../components/States'
import { formatCurrency, formatDateTime, formatInteger } from '../utils/formatters'

interface MonthlyBalance {
  atualizadoEm: string
  total: number
  valorTotal: number
  datasEstimadas: number
  pagina: number
  totalPaginas: number
  eventos: Array<{ nomeEvento: string; tickets: number; valorTotal: number }>
  vendas: Array<{
    id: string; codigoPedido: string | null; nomePessoa: string; nomeEvento: string
    lote: string; distancia: string; aprovadoEm: string; dataEstimada: boolean
  }>
}

function currentMonth() {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit',
  }).formatToParts(new Date())
  return `${parts.find((part) => part.type === 'year')!.value}-${parts.find((part) => part.type === 'month')!.value}`
}

export function MonthlyBalancePage() {
  const { setHeaderContext } = useOutletContext<{ setHeaderContext: (context: HeaderContext) => void }>()
  const [month, setMonth] = useState(currentMonth)
  const [page, setPage] = useState(1)
  const [selectedEvent, setSelectedEvent] = useState('')
  const eventsQuery = useQuery({
    queryKey: ['dashboard-events'],
    queryFn: adminApi.getEvents,
    staleTime: 60_000,
  })
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month >= '2000-01' && month <= '9998-12'
  const query = useQuery({
    queryKey: ['monthly-balance', month, selectedEvent, page],
    queryFn: () => apiFetch<MonthlyBalance>('/admin/dashboard/balanco-mensal', {}, { mes: month, pagina: page, nomeEvento: selectedEvent }),
    enabled: validMonth,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  })
  const { data } = query

  useEffect(() => {
    setHeaderContext({ updatedAt: data?.atualizadoEm, isFetching: query.isFetching })
    return () => setHeaderContext({})
  }, [setHeaderContext, data?.atualizadoEm, query.isFetching])

  return (
    <>
      <section className="page-heading">
        <div><p className="eyebrow">Vendas</p><h1>Balanço mensal</h1>
          <p>Tickets aprovados e valor total vendido {selectedEvent ? `em ${selectedEvent}` : 'em todos os eventos'}.</p></div>
      </section>
      <section className="filter-panel" aria-label="Filtros do balanço mensal">
        <div className="field field--event">
          <label htmlFor="balance-event">Evento</label>
          <select id="balance-event" value={selectedEvent} disabled={eventsQuery.isLoading}
            onChange={(event) => { setSelectedEvent(event.target.value); setPage(1) }}>
            <option value="">Todos os eventos</option>
            {(eventsQuery.data ?? []).map((event) => (
              <option value={event.nomeEvento} key={event.nomeEvento}>{event.nomeEvento}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="balance-month">Mês de aprovação</label>
          <input id="balance-month" type="month" min="2000-01" max="9998-12" value={month}
            onChange={(event) => { setMonth(event.target.value); setPage(1) }} />
        </div>
        <button className="button button--secondary" type="button" onClick={() => { setMonth(currentMonth()); setPage(1) }}>Mês atual</button>
        <button className="button button--primary" type="button" disabled={!validMonth || query.isFetching}
          onClick={() => void query.refetch()}><RefreshCw size={17} />{query.isFetching ? 'Atualizando...' : 'Atualizar'}</button>
      </section>
      {eventsQuery.isError && <ErrorState message="Não foi possível carregar os eventos." onRetry={() => void eventsQuery.refetch()} />}
      {!validMonth && <p role="alert">Selecione um mês válido.</p>}
      {validMonth && query.isLoading && <FullPageLoader label="Carregando balanço mensal..." />}
      {validMonth && query.isError && <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />}
      {validMonth && data && !query.isError && <>
        <div className="metrics-grid">
          <MetricCard label="Tickets aprovados" value={formatInteger(data.total)} helper="Total do mês, em todas as páginas" icon={Ticket} tone="success" />
          <MetricCard label="Valor total vendido" value={formatCurrency(data.valorTotal)} helper="Total pago pelos compradores, incluindo taxas" icon={Banknote} />
          <MetricCard label="Eventos com vendas" value={formatInteger(data.eventos.length)} helper="Eventos com tickets aprovados no mês" icon={CalendarDays} />
        </div>
        <p>Período pela aprovação do pagamento, no horário de Brasília. Cancelados e reembolsados não entram no balanço.</p>
        {data.datasEstimadas > 0 && <p role="status"><strong>{formatInteger(data.datasEstimadas)} ticket(s) com data estimada:</strong> registros antigos sem data de aprovação usam a data do registro do pagamento ou da criação do pedido.</p>}
        {data.total === 0 ? <div className="panel"><EmptyState title="Nenhuma venda aprovada neste mês" description="Selecione outro mês ou evento para consultar as vendas." /></div> : <>
          <section className="panel" aria-label="Vendas por evento">
            <div className="panel__header"><div><h2>Resumo por evento</h2><p>Totais de todas as vendas aprovadas do mês.</p></div></div>
            <div className="table-wrap"><table>
              <thead><tr><th scope="col">Evento</th><th scope="col">Tickets aprovados</th><th scope="col">Valor total vendido</th></tr></thead>
              <tbody>{data.eventos.map((event) => <tr key={event.nomeEvento}><td>{event.nomeEvento}</td><td>{formatInteger(event.tickets)}</td><td>{formatCurrency(event.valorTotal)}</td></tr>)}</tbody>
            </table></div>
          </section>
          <section className="panel" aria-label="Lista de vendas aprovadas">
            <div className="panel__header"><div><h2>Vendas aprovadas</h2><p>{formatInteger(data.total)} tickets no mês · 50 por página</p></div></div>
            <div className="table-wrap"><table>
              <thead><tr><th scope="col">Pedido</th><th scope="col">Participante</th><th scope="col">Evento</th><th scope="col">Kit/lote</th><th scope="col">Distância</th><th scope="col">Aprovação (Brasília)</th></tr></thead>
              <tbody>{data.vendas.map((sale) => <tr key={sale.id}>
                <td>{sale.codigoPedido ?? '—'}</td><td>{sale.nomePessoa}</td><td>{sale.nomeEvento}</td><td>{sale.lote}</td><td>{sale.distancia}</td>
                <td>{formatDateTime(sale.aprovadoEm)}{sale.dataEstimada && ' (estimada)'}</td>
              </tr>)}</tbody>
            </table></div>
            <div className="pagination">
              <button className="button button--secondary" type="button" disabled={page <= 1 || query.isFetching} onClick={() => setPage((value) => value - 1)}>Anterior</button>
              <span aria-live="polite">Página {data.pagina} de {data.totalPaginas}</span>
              <button className="button button--secondary" type="button" disabled={page >= data.totalPaginas || query.isFetching} onClick={() => setPage((value) => value + 1)}>Próxima</button>
            </div>
          </section>
        </>}
      </>}
    </>
  )
}
