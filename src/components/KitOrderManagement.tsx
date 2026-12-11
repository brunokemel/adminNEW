import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { adminApi } from '../api/admin'
import { ErrorState } from './States'
import type { Inscricao } from '../types/dashboard'

type Props = {
  order: Inscricao
  mode: 'edit' | 'transfer'
  onClose: () => void
  onSaved: (message: string) => Promise<void>
}

function ManagementForm({ order, mode, onClose, onSaved, detail, onPending }: Props & { detail: Record<string, unknown>; onPending: (pending: boolean) => void }) {
  const value = (key: string) => String(detail[key] ?? '')
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [draft, setDraft] = useState({
    numeroCamisa: value('numeroCamisa'), nomeNaCamisa: value('nomeNaCamisa'),
    corCamisa: value('corCamisa'), equipe: value('equipe'),
    nomePessoa: '', cpf: '', email: '', dataNascimento: '', contato: '',
    codigoComprovante: '', comprovanteConferido: false,
  })
  const save = useMutation({
    mutationFn: () => mode === 'edit'
      ? adminApi.updateKitDetails(order.id, {
        numeroCamisa: draft.numeroCamisa.trim().toUpperCase(), nomeNaCamisa: draft.nomeNaCamisa.trim(),
        corCamisa: draft.corCamisa.trim(), equipe: draft.equipe.trim(), esperadoAtualizadoEm: value('atualizadoEm'),
      })
      : adminApi.transferOrder(order.id, {
        nomePessoa: draft.nomePessoa.trim(), cpf: draft.cpf.replace(/\D/g, ''), email: draft.email.trim().toLowerCase(),
        dataNascimento: draft.dataNascimento, contato: draft.contato.trim(), codigoComprovante: draft.codigoComprovante.trim(),
        comprovanteConferido: draft.comprovanteConferido, esperadoAtualizadoEm: value('atualizadoEm'),
      }),
    onSuccess: async (result) => { await onSaved(result.message); onClose() },
  })
  useEffect(() => { onPending(save.isPending) }, [save.isPending, onPending])
  function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (mode === 'transfer') {
      if (draft.cpf.replace(/\D/g, '').length !== 11) { setError('Informe os 11 dígitos do CPF do novo titular.'); return }
      if (!draft.comprovanteConferido) { setError('Confira o comprovante apresentado antes de continuar.'); return }
      if (!confirming) { setConfirming(true); return }
    }
    save.mutate()
  }
  function input(key: Exclude<keyof typeof draft, 'comprovanteConferido'>, label: string, required = false, type = 'text', maxLength = 120) {
    return <div className="field" key={key}><label htmlFor={`manage-${key}`}>{label}</label><input id={`manage-${key}`} type={type} maxLength={maxLength} required={required} value={draft[key]} onChange={(event) => { setDraft({ ...draft, [key]: event.target.value }); setConfirming(false); save.reset() }} /></div>
  }
  const blocked = detail.status !== 'APROVADO' || Boolean(detail.kitEntregueEm) || !value('atualizadoEm')
  return <form onSubmit={submit}>
    <p>{String(detail.nomePessoa ?? order.nome)} · {order.nomeEvento} · {order.lote}</p>
    {blocked && <p className="form-error" role="alert">Alterações exigem pagamento aprovado e kit ainda não entregue.</p>}
    <fieldset disabled={save.isPending || blocked} className="kit-management-fields">
      {mode === 'edit' ? <>
        {input('numeroCamisa', 'Tamanho da camisa', false, 'text', 20)}
        {input('nomeNaCamisa', 'Nome na camisa', false)}
        {input('corCamisa', 'Cor da camisa', false, 'text', 60)}
        {input('equipe', 'Equipe', false)}
        <p className="kit-management-note">Informe o tamanho usado pelo evento, por exemplo P, M, G ou GG.</p>
      </> : <>
        <p className="kit-management-note">O novo titular acessará a compra e o comprovante em Minhas compras usando CPF e e-mail. Não precisa ter comprado antes.</p>
        {input('nomePessoa', 'Nome completo do novo titular', true)}
        {input('cpf', 'CPF do novo titular', true, 'text', 14)}
        {input('email', 'E-mail do novo titular', true, 'email', 254)}
        {input('dataNascimento', 'Nascimento do novo titular', true, 'date')}
        {input('contato', 'Telefone do novo titular', true, 'tel', 30)}
        {input('codigoComprovante', 'Código do pedido no comprovante apresentado', true, 'text', 120)}
        <label className="kit-management-check"><input type="checkbox" checked={draft.comprovanteConferido} onChange={(event) => { setDraft({ ...draft, comprovanteConferido: event.target.checked }); setConfirming(false) }} required />Conferi o comprovante original apresentado e os dados do novo titular.</label>
        <p className="kit-management-note">O titular anterior perde acesso a esta inscrição. O repasse mantém o kit, o valor pago e o número da inscrição.</p>
      </>}
      {confirming && <p className="kit-management-note" role="status">Confirmar repasse de {String(detail.nomePessoa ?? order.nome)} para {draft.nomePessoa}, CPF {draft.cpf}, e-mail {draft.email}?</p>}
      <button type="submit" className="button button--primary">{save.isPending ? 'Salvando...' : mode === 'edit' ? 'Salvar dados do kit' : confirming ? 'Confirmar repasse' : 'Revisar repasse'}</button>
    </fieldset>
    {(error || save.isError) && <p className="form-error" role="alert">{error || save.error?.message}</p>}
    <button type="button" className="button button--secondary" onClick={onClose} disabled={save.isPending}>Cancelar</button>
  </form>
}

export function KitOrderManagement(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  const detail = useQuery({ queryKey: ['kit-management', props.order.id], queryFn: () => adminApi.getOrderDetail(props.order.id), staleTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, gcTime: 0 })
  useEffect(() => { dialog.current?.showModal() }, [])
  return <dialog className="participant-modal kit-management-modal" ref={dialog} onCancel={(event) => { event.preventDefault(); if (!saving) props.onClose() }} aria-labelledby="kit-management-title">
    <header className="participant-modal__header"><h2 id="kit-management-title">{props.mode === 'edit' ? 'Editar dados do kit' : 'Repassar inscrição'}</h2><button type="button" className="icon-button" aria-label="Fechar" onClick={props.onClose} disabled={saving}><X size={20} /></button></header>
    {detail.isPending && <p role="status">Carregando dados atuais...</p>}
    {detail.isError && <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />}
    {detail.data && <ManagementForm {...props} detail={detail.data} onPending={setSaving} />}
  </dialog>
}
