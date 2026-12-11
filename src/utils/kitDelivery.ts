import type { Inscricao } from '../types/dashboard'

export function kitDeliveryPayload(order: Inscricao, expectedVersion?: string) {
  if (order.status !== 'APROVADO' || order.kitEntregueEm) {
    throw new Error('A entrega exige pagamento aprovado e kit ainda não entregue.')
  }
  // Participantes fictícios são imutáveis e a API não fornece versão para eles.
  if (order.somenteTeste) return { id: order.id }
  if (!expectedVersion || expectedVersion !== order.atualizadoEm) {
    throw new Error('Dados ou titular alterados. Atualize a consulta antes de entregar o kit.')
  }
  return { id: order.id, esperadoAtualizadoEm: expectedVersion }
}
