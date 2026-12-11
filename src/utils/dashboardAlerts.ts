import type { StatusLote } from '../types/events'

export function getRemainingLotSlots(lote: StatusLote) {
  return Math.max(0, lote.vagasRestantesTotal ?? lote.vagasRestantes)
}

export function getLowCapacityLots(lotes: StatusLote[], now = Date.now()) {
  const seen = new Set<string>()
  return lotes.filter((lote) => {
    const capacity = lote.capacidadeTotal ?? lote.capacidadeGrupo ?? lote.capacidade
    if (!lote.ativo || lote.ilimitado || capacity <= 0 || capacity >= Number.MAX_SAFE_INTEGER) return false
    if (lote.viradaPorData && (
      (lote.dataInicio && new Date(lote.dataInicio).getTime() > now) ||
      (lote.dataFim && new Date(lote.dataFim).getTime() < now)
    )) return false
    if (getRemainingLotSlots(lote) > capacity * 0.1) return false
    const key = JSON.stringify([lote.nomeEvento, lote.distancia, lote.grupoCapacidade ?? lote.id])
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).sort((a, b) => getRemainingLotSlots(a) - getRemainingLotSlots(b))
}
