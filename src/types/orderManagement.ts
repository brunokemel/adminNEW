export interface KitDetailsPayload {
  numeroCamisa: string
  nomeNaCamisa: string
  corCamisa: string
  equipe: string
  esperadoAtualizadoEm: string
}

export interface TransferOrderPayload {
  nomePessoa: string
  cpf: string
  email: string
  dataNascimento: string
  contato: string
  codigoComprovante: string
  comprovanteConferido: boolean
  esperadoAtualizadoEm: string
}

export interface OrderManagementResult {
  message: string
  id: string
}
