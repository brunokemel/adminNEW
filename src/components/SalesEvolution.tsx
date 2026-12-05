import { useQuery } from '@tanstack/react-query'
import { BarChart3, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { adminApi } from '../api/admin'
import type { DashboardFilters, SalesChange, SalesEvolutionResponse } from '../types/dashboard'
import { formatCurrency, formatInteger } from '../utils/formatters'
import { todayInSaoPaulo } from '../utils/dates'
import { EmptyState, ErrorState } from './States'

type Metric = 'inscricoes' | 'arrecadacao'
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
const dayLabel = (day: string) => day.split('-').reverse().join('/')

function Change({ change, money = false }: { change: SalesChange; money?: boolean }) {
  const value = money ? formatCurrency(change.diferenca) : formatInteger(change.diferenca)
  return <span>{change.diferenca > 0 ? '+' : ''}{value} · {change.percentual === null
    ? 'sem base percentual (anterior zerado)'
    : `${change.percentual > 0 ? '+' : ''}${number.format(change.percentual)}%`}</span>
}

function EvolutionChart({ data }: { data: SalesEvolutionResponse }) {
  const [metric, setMetric] = useState<Metric>('inscricoes')
  const [selected, setSelected] = useState(data.serie.length - 1)
  const current = data.serie[selected]!
  const previous = data.serieAnterior[selected]!
  const money = metric === 'arrecadacao'
  const values = data.serie.map((day) => money ? day.arrecadacao : day.aprovadas)
  const previousValues = data.serieAnterior.map((day) => money ? day.arrecadacao : day.aprovadas)
  const pending = data.serie.map((day) => day.pendentes)
  const max = Math.max(1, ...values, ...previousValues, ...(money ? [] : pending))
  const ceiling = money ? Math.ceil(max / 4) * 4 : Math.max(4, Math.ceil(max / 4) * 4)
  const width = 800
  const height = 280
  const left = 74
  const right = 22
  const top = 20
  const bottom = 38
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const x = (index: number) => left + (values.length === 1 ? plotWidth / 2 : index / (values.length - 1) * plotWidth)
  const y = (value: number) => top + plotHeight - value / ceiling * plotHeight
  const points = (series: number[]) => series.map((value, index) => `${x(index)},${y(value)}`).join(' ')
  const ticks = [...new Set(Array.from({ length: Math.min(7, values.length) }, (_, index) =>
    Math.round(index * (values.length - 1) / Math.max(1, Math.min(7, values.length) - 1))))]

  return <>
    <div className="sales-evolution__toolbar">
      <div className="segmented-control" role="group" aria-label="Métrica do gráfico">
        <button type="button" className={!money ? 'is-active' : ''} aria-pressed={!money} onClick={() => setMetric('inscricoes')}>Inscrições</button>
        <button type="button" className={money ? 'is-active' : ''} aria-pressed={money} onClick={() => setMetric('arrecadacao')}>Arrecadação</button>
      </div>
      <div className="sales-evolution__legend">
        <span><i className="sales-evolution__dot" />{money ? 'Arrecadação aprovada' : 'Inscrições aprovadas'}</span>
        {!money && <span><i className="sales-evolution__dot sales-evolution__dot--pending" />Ainda pendentes</span>}
        <span><i className="sales-evolution__dot sales-evolution__dot--previous" />{money ? 'Arrecadação anterior' : 'Aprovadas no período anterior'}</span>
      </div>
    </div>
    <div className="sales-evolution__chart-wrap">
      <svg className="sales-evolution__chart" viewBox={`0 0 ${width} ${height}`} role="img"
        aria-label={`Evolução diária de ${money ? 'arrecadação' : 'inscrições'}. Valores exatos no seletor de dia e na tabela abaixo.`}
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          const position = ((event.clientX - bounds.left) / bounds.width * width - left) / plotWidth
          setSelected(Math.min(values.length - 1, Math.max(0, Math.round(position * (values.length - 1)))))
        }}>
        {Array.from({ length: 5 }, (_, index) => {
          const value = ceiling / 4 * index
          return <g key={index}>
            <line x1={left} x2={width - right} y1={y(value)} y2={y(value)} className="sales-evolution__grid-line" />
            <text x={left - 10} y={y(value) + 4} textAnchor="end">{money ? `R$ ${compact.format(value)}` : formatInteger(value)}</text>
          </g>
        })}
        {ticks.map((index) => <text key={index} x={x(index)} y={height - 12} textAnchor="middle">{dayLabel(data.serie[index]!.data).slice(0, 5)}</text>)}
        <polyline points={points(previousValues)} className="sales-evolution__line sales-evolution__line--previous" />
        {!money && <polyline points={points(pending)} className="sales-evolution__line sales-evolution__line--pending" />}
        <polyline points={points(values)} className="sales-evolution__line" />
        <line x1={x(selected)} x2={x(selected)} y1={top} y2={height - bottom} className="sales-evolution__cursor" />
        <circle cx={x(selected)} cy={y(previousValues[selected]!)} r="4" fill="#68798b" />
        {!money && <circle cx={x(selected)} cy={y(pending[selected]!)} r="4" fill="#a66b05" />}
        <circle cx={x(selected)} cy={y(values[selected]!)} r="5" fill="#0b9b69" />
      </svg>
    </div>
    <div className="sales-evolution__day">
      {data.serie.length > 1
        ? <label htmlFor="sales-day">Dia: <strong>{dayLabel(current.data)}</strong></label>
        : <span>Dia: <strong>{dayLabel(current.data)}</strong></span>}
      {data.serie.length > 1 && <input id="sales-day" type="range" min={0} max={data.serie.length - 1} value={selected}
        aria-valuetext={dayLabel(current.data)} onChange={(event) => setSelected(Number(event.target.value))} />}
      <div className="sales-evolution__day-values" aria-live="polite">
        <span>Aprovadas: <strong>{formatInteger(current.aprovadas)}</strong></span>
        <span>Ainda pendentes: <strong>{formatInteger(current.pendentes)}</strong></span>
        <span>Arrecadação: <strong>{formatCurrency(current.arrecadacao)}</strong></span>
        <span>Anterior ({dayLabel(previous.data)}): <strong>{money ? formatCurrency(previous.arrecadacao) : `${formatInteger(previous.aprovadas)} aprovadas`}</strong></span>
      </div>
    </div>
    <details className="sales-evolution__table">
      <summary>Ver dados diários em tabela</summary>
      <div className="table-wrap"><table>
        <thead><tr><th scope="col">Dia</th><th scope="col">Aprovadas</th><th scope="col">Ainda pendentes</th><th scope="col">Arrecadação</th><th scope="col">Dia anterior comparado</th><th scope="col">Aprovadas anteriores</th><th scope="col">Arrecadação anterior</th></tr></thead>
        <tbody>{data.serie.map((day, index) => <tr key={day.data}>
          <td>{dayLabel(day.data)}</td><td>{formatInteger(day.aprovadas)}</td><td>{formatInteger(day.pendentes)}</td><td>{formatCurrency(day.arrecadacao)}</td>
          <td>{dayLabel(data.serieAnterior[index]!.data)}</td><td>{formatInteger(data.serieAnterior[index]!.aprovadas)}</td><td>{formatCurrency(data.serieAnterior[index]!.arrecadacao)}</td>
        </tr>)}</tbody>
      </table></div>
    </details>
  </>
}

export function SalesEvolution({ filters }: { filters: DashboardFilters }) {
  const query = useQuery({
    queryKey: ['sales-evolution', filters.nomeEvento, filters.dataInicio, filters.dataFim],
    queryFn: () => adminApi.getSalesEvolution(filters),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  })
  const data = query.data
  const hasMovement = data && [data.atual, data.anterior].some((total) => total.aprovadas > 0 || total.pendentes > 0)
  const today = todayInSaoPaulo()

  return <section className="panel sales-evolution" aria-labelledby="sales-evolution-title">
    <div className="panel__header">
      <div><h2 id="sales-evolution-title"><BarChart3 size={21} aria-hidden="true" /> Evolução das vendas</h2>
        <p>{filters.nomeEvento || 'Todos os eventos'} · comparação com o período anterior de mesma duração</p></div>
      <button className="button button--secondary" type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>
        <RefreshCw size={17} className={query.isFetching ? 'spin' : ''} />Atualizar gráfico
      </button>
    </div>
    {query.isLoading ? <div className="sales-evolution__loading" role="status">Carregando evolução das vendas…</div>
      : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      : data ? <>
        <div className="sales-evolution__periods">
          <span><strong>Atual:</strong> {dayLabel(data.periodo.dataInicio)} a {dayLabel(data.periodo.dataFim)}</span>
          <span><strong>Anterior:</strong> {dayLabel(data.periodoAnterior.dataInicio)} a {dayLabel(data.periodoAnterior.dataFim)}</span>
          <span>{data.periodo.dias} {data.periodo.dias === 1 ? 'dia' : 'dias'} em cada período · Brasília</span>
        </div>
        <div className="sales-evolution__metrics">
          {([
            ['aprovadas', 'Inscrições aprovadas'],
            ['arrecadacao', 'Arrecadação aprovada'],
            ['pendentes', 'Ainda pendentes'],
          ] as const).map(([key, label]) => <article key={key}>
            <span>{label}</span>
            <strong>{key === 'arrecadacao' ? formatCurrency(data.atual[key]) : formatInteger(data.atual[key])}</strong>
            <small>Anterior: {key === 'arrecadacao' ? formatCurrency(data.anterior[key]) : formatInteger(data.anterior[key])}</small>
            <div className={`sales-evolution__change${key === 'pendentes' ? '' : data.comparacao[key].diferenca > 0 ? ' sales-evolution__change--up' : data.comparacao[key].diferenca < 0 ? ' sales-evolution__change--down' : ''}`}>
              <Change change={data.comparacao[key]} money={key === 'arrecadacao'} />
            </div>
          </article>)}
        </div>
        <div className="sales-evolution__notes">
          <p>Aprovadas e arrecadação pela data de aprovação, incluindo taxas. Pendentes pela criação, considerando o status atual. Cancelados e reembolsados ficam fora.</p>
          <p>A linha anterior compara o 1º dia de cada período, o 2º dia e assim por diante.</p>
          {data.periodo.dataInicio <= today && data.periodo.dataFim >= today && <p>O dia de hoje está incompleto; o período anterior inclui dias completos.</p>}
          {data.atual.datasEstimadas + data.anterior.datasEstimadas > 0 && <p role="status">{formatInteger(data.atual.datasEstimadas + data.anterior.datasEstimadas)} inscrição(ões) com data de aprovação estimada pelo registro do pagamento ou criação do pedido.</p>}
        </div>
        {hasMovement ? <EvolutionChart key={`${data.periodo.dataInicio}/${data.periodo.dataFim}/${filters.nomeEvento}`} data={data} />
          : <EmptyState title="Nenhuma movimentação nos dois períodos" description="Altere o evento ou as datas para consultar outras vendas." />}
      </> : null}
  </section>
}
