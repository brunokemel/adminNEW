import test from 'node:test'
import assert from 'node:assert/strict'
import { kitDeliveryPayload } from '../src/utils/kitDelivery.ts'
import type { Inscricao } from '../src/types/dashboard.ts'

const version = '2026-12-11T12:00:00.000Z'
const order = { id: 'order-1', status: 'APROVADO', atualizadoEm: version } as Inscricao

test('entrega real envia a versão conferida', () => {
  assert.deepEqual(kitDeliveryPayload(order, version), { id: order.id, esperadoAtualizadoEm: version })
})

test('mudança de dados ou titular e versão ausente impedem entrega', () => {
  assert.throws(() => kitDeliveryPayload(order), /Dados ou titular alterados/)
  assert.throws(() => kitDeliveryPayload({ ...order, atualizadoEm: '2026-12-11T12:01:00.000Z' }, version), /Dados ou titular alterados/)
  assert.throws(() => kitDeliveryPayload({ ...order, atualizadoEm: undefined }, version), /Dados ou titular alterados/)
})

test('pagamento não aprovado e entrega repetida são bloqueados', () => {
  for (const status of ['PENDENTE', 'REJEITADO', 'CANCELADO']) {
    assert.throws(() => kitDeliveryPayload({ ...order, status }, version), /pagamento aprovado/)
  }
  assert.throws(() => kitDeliveryPayload({ ...order, kitEntregueEm: version }, version), /ainda não entregue/)
})

test('participante fictício permite teste sem versão, preservando bloqueios', () => {
  assert.deepEqual(kitDeliveryPayload({ ...order, somenteTeste: true, atualizadoEm: undefined }), { id: order.id })
  assert.throws(() => kitDeliveryPayload({ ...order, somenteTeste: true, status: 'PENDENTE' }), /pagamento aprovado/)
})
