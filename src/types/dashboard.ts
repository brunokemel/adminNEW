export type PeriodPreset = 'today' | '7days' | 'month' | 'custom'

export interface EventLotOption {
  id?: string
  nomeEvento: string
  distancia: string
  lote: string
  capacidade: number
  ativo?: boolean
  grupoCapacidade?: CapacidadeGrupo | null
  precos?: number[]
}

export interface AdminEvent {
  nomeEvento: string
  cpfsTeste?: string[]
  origemTeste?: string
  contagemStatusTeste?: Record<string, number>
  somentePainel?: boolean
  copiaTesteEm?: string
  totalParticipantesTeste?: number
  exemplosTeste?: Array<{ cpf: string; status: string }>
  lotes: EventLotOption[]
}

export interface DashboardSummaryMetrics {
  inscricoesAprovadas: number
  pedidosPendentes: number
  pedidosRejeitados: number
  pedidosCancelados: number
  valorArrecadado: number
  valorInscricoes: number
  valorTaxas: number
  ticketMedio: number
  vagasRestantes?: number
}

export interface CapacidadeGrupo {
  id: string
  capacidadeTotal: number
}

export interface DashboardLotMetrics {
  nomeEvento: string
  distancia: string
  lote: string
  capacidade: number
  vendidos: number
  pendentes: number
  vagasRestantes: number
  percentualVendido: number
  valorArrecadado: number
  valorInscricoes: number
  valorTaxas: number
  precos: number[]
  grupoCapacidade?: CapacidadeGrupo | null
}

export interface DashboardResponse {
  atualizadoEm: string
  distanciasSelecionadas: Array<{
    nomeEvento: string
    distancia: string
  }>
  resumo: DashboardSummaryMetrics
  lotes: DashboardLotMetrics[]
}

export interface SessionResponse {
  authenticated: boolean
  expiresAt?: string
}

export interface DailySales {
  data: string
  aprovadas: number
  pendentes: number
  arrecadacao: number
  datasEstimadas: number
}

export interface SalesChange {
  diferenca: number
  percentual: number | null
}

export interface SalesEvolutionResponse {
  atualizadoEm: string
  fusoHorario: string
  periodo: { dataInicio: string; dataFim: string; dias: number }
  periodoAnterior: { dataInicio: string; dataFim: string; dias: number }
  atual: Omit<DailySales, 'data'>
  anterior: Omit<DailySales, 'data'>
  comparacao: { aprovadas: SalesChange; pendentes: SalesChange; arrecadacao: SalesChange }
  serie: DailySales[]
  serieAnterior: DailySales[]
}

export interface Inscricao {
  id: string | number
  nome: string
  email: string
  nomeEvento: string
  lote: string
  equipe?: string | null
  numeroCamisa?: 'PP' | 'P' | 'M' | 'G' | 'GG' | string | null
  numeroInscricao?: string | number | null
  contato?: string | null
  telefone?: string | null
  distancia?: string | null
  categoria?: string | null
  statusPagamento?: string | null
  totalPago?: number | string | null
  statusComprovante?: string | null
  comprovanteEnviado?: boolean | null
  status: string
  criadoEm: string
  cpf?: string
  aprovadoEm?: string | null
  dataPagamento?: string | null
  dataPagamentoEstimada?: boolean
  pagamentoVerificadoEm?: string | null
  pagamentoSincronizadoEm?: string | null
  resultadoVerificacaoPagamento?: string | null
  somenteTeste?: boolean
  kitEntregueEm?: string | null
  atualizadoEm?: string
  nomeNaCamisa?: string
  corCamisa?: string
  itens?: Array<{ id: string; titulo: string; quantidade: number }>
  [key: string]: unknown
}

export interface InscricoesResponse {
  pagina: number
  limite: number
  total: number
  totalPaginas: number
  inscricoes: Inscricao[]
}

export interface ReportParticipant {
  id: string
  nome: string
  cpf: string
  lote: string
  distancia?: string | null
  numeroInscricao?: number | null
}

export interface ResumoEquipe {
  nome: string
  participantes: number
  lotes: string[]
}

export interface EventoEquipasResponse {
  totalEquipas: number
  totalParticipantesEmEquipas: number
  equipas: ResumoEquipe[]
}

export interface RefundRequest {
  id: string | number
  nome?: string
  email?: string
  nomeEvento?: string
  lote?: string
  motivo?: string
  status?: string
  criadoEm?: string
  createdAt?: string
  [key: string]: unknown
}

export interface NewEventLotPayload {
  nomeEvento: string
  distancia: string
  lote: string
  capacidade: number
  grupoCapacidade?: string
  precos: number[]
  ativo: boolean
}

export interface Coupon {
  id: string
  codigo: string
  nomeEvento: string
  desconto: number
  ativo: boolean
  criadoEm: string
  limiteUsos?: number | null
  usos?: number
  validadeAte?: string | null
}

export interface CouponPayload {
  codigo: string
  nomeEvento: string
  desconto: number
  id?: string
  limiteUsos?: number | null
  validadeAte?: string | null
}

export interface DashboardFilters {
  nomeEvento: string
  dataInicio: string
  dataFim: string
  equipe?: string
  numeroCamisa?: string
  numeroInscricao?: string
  status?: 'PENDENTE' | 'APROVADO' | 'REJEITADO' | 'CANCELADO' | ''
  lote?: string
  busca?: string
  cpf?: string
  pagina?: number
  email?: string
  dataNascimento?: string
  nomeAproximado?: string
  limite?: number
}
