import test from 'node:test'
import assert from 'node:assert/strict'
import { getLowCapacityLots, getRemainingLotSlots } from '../src/utils/dashboardAlerts.ts'
import { agruparLotesPorCapacidade } from '../src/utils/loteGrouping.ts'
import type { StatusLote } from '../src/types/events.ts'
import type { DashboardLotMetrics } from '../src/types/dashboard.ts'

const lot: StatusLote = {
  id: 'silvetes', nomeEvento: 'Desafio Silvetes 2027', distancia: 'virtual', lote: 'Etapa mensal',
  capacidade: 100, vendidos: 67, reservados: 91, vagasRestantes: 33, vagasReservaveis: 9,
  percentualVendido: 67, ativo: true, disponivel: true, motivoIndisponibilidade: null,
  dataInicio: null, dataFim: null, viradaPorData: true, viradaPorCapacidade: true,
  grupoCapacidade: null, capacidadeGrupo: null, precos: [],
}

test('67 aprovados e 24 pendentes deixam 33 vagas e não geram alerta de lotação', () => {
  assert.equal(getRemainingLotSlots(lot), 33)
  assert.deepEqual(getLowCapacityLots([lot]), [])
})

test('alerta começa com 90 aprovados, ordena por vagas não vendidas e zera ao esgotar', () => {
  const lots = [
    { ...lot, id: 'dez', vendidos: 90, vagasRestantes: 10, vagasReservaveis: 0 },
    { ...lot, id: 'esgotado', vendidos: 100, vagasRestantes: 0, vagasReservaveis: 0 },
    { ...lot, id: 'onze', vendidos: 89, vagasRestantes: 11, vagasReservaveis: 0 },
  ]
  assert.deepEqual(getLowCapacityLots(lots).map(item => item.id), ['esgotado', 'dez'])
})

test('alerta usa as vagas do grupo compartilhado e não duplica os kits', () => {
  const shared = { ...lot, capacidadeTotal: 100, vagasRestantesTotal: 8, grupoCapacidade: 'grupo' }
  assert.equal(getRemainingLotSlots(shared), 8)
  assert.equal(getLowCapacityLots([shared, { ...shared, id: 'outro-kit' }]).length, 1)
})

test('capacidade compartilhada mantém pendentes no relatório sem descontar das vagas', () => {
  const metrics: DashboardLotMetrics = {
    nomeEvento: lot.nomeEvento, distancia: lot.distancia, lote: 'Completo', capacidade: 100,
    vendidos: 40, pendentes: 20, vagasRestantes: 33, percentualVendido: 40,
    valorArrecadado: 0, valorInscricoes: 0, valorTaxas: 0, precos: [],
    grupoCapacidade: { id: 'grupo', capacidadeTotal: 100 },
  }
  const [group] = agruparLotesPorCapacidade([
    metrics, { ...metrics, lote: 'Simples', vendidos: 27, pendentes: 4 },
  ])
  assert.equal(group!.vendidosTotais, 67)
  assert.equal(group!.pendentesTotais, 24)
  assert.equal(group!.vagasRestantes, 33)
})
