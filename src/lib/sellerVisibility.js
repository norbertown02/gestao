// Uma pessoa permanece no catálogo para preservar o histórico do Ultra,
// mas só ocupa linha zerada nos relatórios quando possui login comercial ativo.
export function vendedorTemLoginAtivo(vendedor) {
  return vendedor?.has_active_login === true
}

export function filtrarVendedoresVisiveis(vendedores, ultraIdsComVenda = new Set()) {
  const ids = ultraIdsComVenda instanceof Set
    ? ultraIdsComVenda
    : new Set(ultraIdsComVenda)
  return (vendedores || []).filter(vendedor =>
    vendedorTemLoginAtivo(vendedor) || ids.has(Number(vendedor.id)))
}
