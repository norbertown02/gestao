const text = value => typeof value === 'string' ? value.trim() : ''

export function orderCustomer(farm, fallback = '') {
  const client = text(farm?.owner) || text(farm?.ownerName) || text(farm?.owner_name) || text(farm?.name) || text(fallback) || 'Cliente não identificado'
  const farmName = text(farm?.name)
  const location = [text(farm?.city), text(farm?.state)].filter(Boolean).join(' / ')
  return { client, farm: farmName || 'Fazenda não informada', location: location || 'Cidade não informada' }
}
