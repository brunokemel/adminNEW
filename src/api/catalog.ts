import type { CatalogConfig, CatalogEvent, CatalogMedia } from '../catalog/catalogRules'
import { apiFetch } from './http'

export const catalogApi = {
  list: (trash = false) => apiFetch<{ eventos: CatalogEvent[] }>('/admin/catalogo/corridas', {}, trash ? { lixeira: true } : undefined),
  save: (config: CatalogConfig, current: CatalogEvent | null) => apiFetch<CatalogEvent>(
    `/admin/catalogo/corridas${current ? `/${encodeURIComponent(current.id)}` : ''}`,
    { method: current ? 'PUT' : 'POST', body: JSON.stringify({ config, versao: current?.versao }) },
  ),
  publish: (event: CatalogEvent, publish: boolean) => apiFetch<CatalogEvent>(
    `/admin/catalogo/corridas/${encodeURIComponent(event.id)}/${publish ? 'publicar' : 'despublicar'}`,
    { method: 'POST', body: JSON.stringify({ versao: event.versao }) },
  ),
  remove: (event: CatalogEvent, confirmation: string) => apiFetch<CatalogEvent>(
    `/admin/catalogo/corridas/${encodeURIComponent(event.id)}`,
    { method: 'DELETE', body: JSON.stringify({ versao: event.versao, confirmacao: confirmation }) },
  ),
  restore: (event: CatalogEvent) => apiFetch<CatalogEvent>(
    `/admin/catalogo/corridas/${encodeURIComponent(event.id)}/restaurar`,
    { method: 'POST', body: JSON.stringify({ versao: event.versao }) },
  ),
  upload: async (file: File) => {
    if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('Use arquivos de até 5 MB.')
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'))
      reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
      reader.readAsDataURL(file)
    })
    return apiFetch<CatalogMedia>('/admin/catalogo/midias', {
      method: 'POST', body: JSON.stringify({ nome: file.name, tipo: file.type, base64 }),
    })
  },
}
