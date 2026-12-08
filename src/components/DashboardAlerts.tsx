import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock3, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../api/admin'
import type { DashboardFilters } from '../types/dashboard'
import { getLowCapacityLots, getRemainingLotSlots } from '../utils/dashboardAlerts'
import { pluralize } from '../utils/formatters'

interface Props {
  filters: DashboardFilters
  pendingOrders: number
}

export function DashboardAlerts({ filters, pendingOrders }: Props) {
  const lotsQuery = useQuery({
    queryKey: ['lot-status', filters.nomeEvento],
    queryFn: () => adminApi.getLotStatus(filters.nomeEvento || undefined),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  })
  const refundsQuery = useQuery({
    queryKey: ['pending-refunds'],
    queryFn: adminApi.getPendingRefunds,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  })
  const lowLots = getLowCapacityLots(lotsQuery.data?.lotes ?? [])
  const refundCount = refundsQuery.data?.length ?? 0
  const ordersParams = new URLSearchParams({
    nomeEvento: filters.nomeEvento,
    dataInicio: filters.dataInicio,
    dataFim: filters.dataFim,
    status: 'PENDENTE',
  })
  const allClear = pendingOrders === 0 && lowLots.length === 0 && refundCount === 0 &&
    lotsQuery.isSuccess && refundsQuery.isSuccess

  return (
    <section className="panel dashboard-alerts" aria-labelledby="dashboard-alerts-title">
      <div className="panel__header">
        <div>
          <h2 id="dashboard-alerts-title">Alertas e pendências</h2>
          <p>Pagamentos do período selecionado · vagas atuais · reembolsos de todos os eventos</p>
        </div>
        <AlertTriangle size={21} aria-hidden="true" />
      </div>
      <div className="dashboard-alerts__list" aria-live="polite">
        {pendingOrders > 0 && (
          <Link className="dashboard-alert" to={`/pedidos?${ordersParams}`}>
            <Clock3 size={21} aria-hidden="true" />
            <div><strong>{pluralize(pendingOrders, 'pagamento pendente', 'pagamentos pendentes')}</strong>
              <p>Consultar pedidos do evento e período selecionados.</p></div>
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        )}
        {lowLots.map((lote) => (
          <Link className={`dashboard-alert${getRemainingLotSlots(lote) === 0 ? ' dashboard-alert--danger' : ''}`}
            key={lote.id}
            to={`/pedidos?${new URLSearchParams({ nomeEvento: lote.nomeEvento, ...(lote.grupoCapacidade ? {} : { lote: lote.lote }), dataInicio: '', dataFim: '' })}`}>
            <AlertTriangle size={21} aria-hidden="true" />
            <div><strong>{getRemainingLotSlots(lote) === 0 ? 'Sem vagas disponíveis' : pluralize(getRemainingLotSlots(lote), 'vaga restante', 'vagas restantes')}</strong>
              <p>{lote.nomeEvento} · {lote.distancia} · {lote.grupoCapacidade ? 'Vagas compartilhadas' : lote.lote}</p>
              <small>Até 10% da capacidade disponível, considerando apenas pagamentos aprovados. Ver pedidos {lote.grupoCapacidade ? 'do evento' : 'do lote'}.</small></div>
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        ))}
        {refundCount > 0 && (
          <Link className="dashboard-alert" to="/reembolsos">
            <RotateCcw size={21} aria-hidden="true" />
            <div><strong>{pluralize(refundCount, 'reembolso aguardando análise', 'reembolsos aguardando análise')}</strong>
              <p>Solicitações pendentes de todos os eventos, sem filtro de período.</p></div>
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        )}
        {(lotsQuery.isLoading || refundsQuery.isLoading) && <p className="dashboard-alerts__status" role="status">Consultando alertas…</p>}
        {lotsQuery.isError && <div className="dashboard-alerts__status" role="alert">Não foi possível consultar as vagas. <button className="button button--secondary" type="button" onClick={() => void lotsQuery.refetch()}>Tentar novamente</button></div>}
        {refundsQuery.isError && <div className="dashboard-alerts__status" role="alert">Não foi possível consultar os reembolsos. <button className="button button--secondary" type="button" onClick={() => void refundsQuery.refetch()}>Tentar novamente</button></div>}
        {allClear && <p className="dashboard-alerts__status dashboard-alerts__status--success"><CheckCircle2 size={20} aria-hidden="true" /> Nenhum alerta nos dados consultados.</p>}
      </div>
    </section>
  )
}
