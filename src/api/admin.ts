import type {
  AdminEvent,
  Coupon,
  CouponPayload,
  DashboardFilters,
  DashboardResponse,
  EventoEquipasResponse,
  InscricoesResponse,
  RefundRequest,
  ReportParticipant,
  SessionResponse,
  SalesEvolutionResponse,
} from '../types/dashboard'
import type {
  CadastroEventoLotes,
  RespostaCadastroLotes,
  StatusLote,
} from '../types/events'
import { apiFetch, downloadProtectedFile, getProtectedFile } from './http'
import type { KitDetailsPayload, TransferOrderPayload, OrderManagementResult } from '../types/orderManagement'

const unwrap = <T>(payload: unknown, keys: string[]): T => {
  if (payload && typeof payload === 'object') {
    for (const key of keys) {
      if (key in payload) return (payload as Record<string, unknown>)[key] as T
    }
  }
  return payload as T
}

const reportPath = (eventName: string) =>
  `/relatorio/${encodeURIComponent(eventName)}/pdf`

export const adminApi = {
  getSession: () => apiFetch<SessionResponse>('/admin/auth/session'),

  login: (password: string) =>
    apiFetch<SessionResponse>('/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  logout: () =>
    apiFetch<{ success: boolean }>('/admin/auth/logout', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  getEvents: async () =>
    unwrap<AdminEvent[]>(await apiFetch<unknown>('/admin/dashboard/eventos'), ['eventos', 'data']),

  getKitDeliveryEvents: async () =>
    unwrap<AdminEvent[]>(await apiFetch<unknown>('/admin/entrega-kits/eventos'), ['eventos', 'data']),

  resetKitDeliveryTest: () => apiFetch<{ message: string; entregasReiniciadas: number }>('/admin/entrega-kits/teste/reiniciar', {
    method: 'POST', body: JSON.stringify({ confirmacao: 'REINICIAR TESTE DE ENTREGA' }),
  }),

  getSummary: async (filters: DashboardFilters) =>
    unwrap<DashboardResponse>(
      await apiFetch<unknown>('/admin/dashboard/resumo', {}, { ...filters }),
      ['dashboard', 'data'],
    ),

  getPendingRefunds: () =>
    apiFetch<RefundRequest[]>('/reembolsos/solicitacoes', {}, { status: 'PENDENTE' }),

  getSalesEvolution: (filters: DashboardFilters) =>
    apiFetch<SalesEvolutionResponse>('/admin/dashboard/evolucao', {}, {
      nomeEvento: filters.nomeEvento,
      dataInicio: filters.dataInicio,
      dataFim: filters.dataFim,
    }),

  createEventLot: (payload: CadastroEventoLotes) =>
    apiFetch<RespostaCadastroLotes>('/admin/eventos/lotes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getEventConfiguration: () => apiFetch<{ lotes: StatusLote[] }>('/admin/eventos/lotes'),

  getLotStatus: (nomeEvento?: string) =>
    apiFetch<{ lotes: StatusLote[] }>(
      '/lotes/status',
      {},
      nomeEvento ? { nomeEvento } : undefined,
    ),

  downloadEventReport: (eventName: string) =>
    downloadProtectedFile(
      reportPath(eventName),
      `relatorio-${eventName.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.pdf`,
    ),

  getEventReport: (eventName: string) => getProtectedFile(reportPath(eventName)),

  downloadEventExcel: (eventName: string) =>
    downloadProtectedFile(
      `/admin/relatorios/${encodeURIComponent(eventName)}/excel`,
      `participantes-${eventName.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.xls`,
    ),

  searchReportParticipants: (eventName: string, busca: string) =>
    apiFetch<{ participantes: ReportParticipant[] }>(
      `/admin/relatorios/${encodeURIComponent(eventName)}/participantes`,
      {},
      { busca },
    ),

  downloadParticipantReport: (eventName: string, participantId: string, participantName: string) =>
    downloadProtectedFile(
      `/admin/relatorios/${encodeURIComponent(eventName)}/participantes/${encodeURIComponent(participantId)}/pdf`,
      `kit-${participantName.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.pdf`,
    ),

  downloadLotReport: (eventName: string, lot: string) =>
    downloadProtectedFile(
      `/relatorio/${encodeURIComponent(eventName)}/lote/${encodeURIComponent(lot)}/pdf`,
      `relatorio-${eventName.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-${lot
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')}.pdf`,
    ),

  getOrderDetail: (id: string | number) => apiFetch<Record<string, unknown>>(`/admin/pedidos/${encodeURIComponent(String(id))}`),

  verifyOrderPayment: (id: string | number) => apiFetch<Record<string, unknown>>(`/admin/pedidos/${encodeURIComponent(String(id))}/verificar-pagamento`, { method: 'POST', body: '{}' }),

  confirmKitDelivery: ({ id, esperadoAtualizadoEm }: { id: string | number; esperadoAtualizadoEm?: string }) =>
    apiFetch<{ id: string; kitEntregueEm: string; message: string }>(`/admin/pedidos/${encodeURIComponent(String(id))}/kit`, {
      method: 'PATCH',
      body: JSON.stringify({ esperadoAtualizadoEm }),
    }),

  getOrderReceipt: (id: string | number) =>
    getProtectedFile(`/admin/pedidos/${encodeURIComponent(String(id))}/comprovante`),

  updateKitDetails: (id: string | number, payload: KitDetailsPayload) =>
    apiFetch<OrderManagementResult>(`/admin/pedidos/${encodeURIComponent(String(id))}/dados-kit`, {
      method: 'PATCH', body: JSON.stringify(payload),
    }),

  transferOrder: (id: string | number, payload: TransferOrderPayload) =>
    apiFetch<OrderManagementResult>(`/admin/pedidos/${encodeURIComponent(String(id))}/repasse`, {
      method: 'POST', body: JSON.stringify(payload),
    }),

  deleteTestOrder: (id: string | number, confirmation: { codigoPedido: string; nomeEvento: string; lote: string; confirmacao: string; fraseConfirmacao: string }) =>
    apiFetch<{ success: boolean; message: string }>(`/admin/pedidos/${encodeURIComponent(String(id))}/teste`, {
      method: 'DELETE', body: JSON.stringify(confirmation),
    }),

  getInscricoes: async (filters: DashboardFilters) => {
    const payload = await apiFetch<unknown>('/admin/inscricoes', {}, { ...filters })
    if (Array.isArray(payload)) {
      return {
        pagina: 1,
        limite: payload.length,
        total: payload.length,
        totalPaginas: 1,
        inscricoes: payload,
      } as InscricoesResponse
    }
    const response = unwrap<Record<string, unknown>>(payload, ['data'])
    const rows = (response?.inscricoes ?? response?.pedidos ?? []) as Array<Record<string, unknown>>
    const inscricoes = rows.map((item) => ({
      ...item,
      nome: item.nome ?? item.nomePessoa ?? '',
      totalPago: item.totalPago ?? item.total ?? null,
      statusComprovante: item.statusComprovante
        ?? (item.comprovanteEnviadoEm ? 'Enviado' : 'Não enviado'),
    }))
    return {
      pagina: Number(response?.pagina ?? filters.pagina ?? 1),
      limite: Number(response?.limite ?? filters.limite ?? 20),
      total: Number(response?.total ?? inscricoes.length),
      totalPaginas: Number(response?.totalPaginas ?? 1),
      inscricoes,
    } as InscricoesResponse
  },

  getEventoEquipas: (nomeEvento: string) =>
    apiFetch<EventoEquipasResponse>(`/admin/eventos/${encodeURIComponent(nomeEvento)}/equipas`),

  getCouponEvents: () => apiFetch<{ corridas: string[] }>('/admin/cupons/corridas'),

  getCoupons: () => apiFetch<{ cupons: Coupon[] }>('/admin/cupons'),

  saveCoupon: (payload: CouponPayload) =>
    apiFetch<{ success?: boolean; message?: string }>('/admin/cupons', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  setCouponActive: (id: string, ativo: boolean) =>
    apiFetch<{ success?: boolean; message?: string }>(`/admin/cupons/${encodeURIComponent(id)}/ativo`, {
      method: 'PATCH',
      body: JSON.stringify({ ativo }),
    }),
}
