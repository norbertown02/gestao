import test from 'node:test'
import assert from 'node:assert/strict'
import {
  filtrarVendedoresVisiveis,
  vendedorTemLoginAtivo,
} from '../src/lib/sellerVisibility.js'

const vendedores = [
  { id: 16, name: 'Ativo', has_active_login: true },
  { id: 53, name: 'Sem login', has_active_login: false },
  { id: 5, name: 'Inativo', has_active_login: false },
]

test('login comercial ativo aparece mesmo sem vendas', () => {
  assert.equal(vendedorTemLoginAtivo(vendedores[0]), true)
  assert.deepEqual(
    filtrarVendedoresVisiveis(vendedores, new Set()).map(v => v.id),
    [16],
  )
})

test('sem login ou inativo aparece apenas quando teve venda no período', () => {
  assert.deepEqual(
    filtrarVendedoresVisiveis(vendedores, new Set([53])).map(v => v.id),
    [16, 53],
  )
  assert.deepEqual(
    filtrarVendedoresVisiveis(vendedores, [5]).map(v => v.id),
    [16, 5],
  )
})

test('códigos numéricos e strings de entrada são normalizados pelo chamador', () => {
  assert.deepEqual(
    filtrarVendedoresVisiveis(vendedores, new Set([Number('53')])).map(v => v.id),
    [16, 53],
  )
})
