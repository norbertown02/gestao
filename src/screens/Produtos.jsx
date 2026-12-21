import { useEffect, useMemo, useState } from 'react'
import { supabaseAdmin } from '../lib/supabase'
import Topbar from '../components/Topbar'
import { COMMERCIAL_CATEGORIES, commercialCategory } from '../lib/productTaxonomy'
import './CommercialClarity.css'
import { hasNetOrderValue, netOrderValue } from '../lib/commercialMetrics'
import { CURRENT_MONTH, CURRENT_YEAR, historyStart, monthOptions, periodRange, previousPeriodRange, yearOptions } from '../lib/commercialPeriod'
import {
  IconAlertTriangle,
  IconDownload,
  IconFilter,
  IconPackage,
  IconReceipt,
  IconTargetArrow,
  IconTrendingDown,
  IconTrendingUp,
} from '@tabler/icons-react'
import {
  AreaChart,
  Area,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

function fmt(n) {
  return Number(n || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function fmtInt(n) {
  return Number(n || 0).toLocaleString('pt-BR', {
    maximumFractionDigits: 0,
  })
}

function fmtK(n) {
  const v = Number(n || 0)

  if (Math.abs(v) >= 1000000) return `R$ ${(v / 1000000).toFixed(1)} mi`
  if (Math.abs(v) >= 1000) return `R$ ${(v / 1000).toFixed(1)} mil`

  return `R$ ${fmt(v)}`
}

function fmtPercent(n) {
  return `${Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

function pct(atual, anterior) {
  const a = Number(atual || 0)
  const b = Number(anterior || 0)

  if (a === 0 && b === 0) return 0
  if (b === 0) return 100

  return ((a - b) / b) * 100
}

function toISO(d) {
  return d.toISOString().split('T')[0]
}

function parseItems(items) {
  if (Array.isArray(items)) return items

  if (typeof items === 'string') {
    try {
      const parsed = JSON.parse(items)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  return []
}

function productName(item) {
  const name = item?.productName || item?.product_name || item?.name || item?.product || 'Produto'
  return String(name).replace(/\s+-\s*$/, '').trim()
}

function productQty(item) {
  return Number(item?.quantity || item?.qty || item?.qtd || 0)
}

function productSubtotal(item) {
  return Number(item?.product_total ?? item?.subtotal ?? item?.total ?? item?.value ?? 0)
}

function productCode(item) {
  return String(item?.product_code || item?.code || '').trim()
}

function catalogProductCode(product) {
  if (!product?.ultra_codproduto) return ''
  return `${product.ultra_codproduto}/${product.ultra_codproduto_clas || 1}`
}

// O Ultra envia o custo do LACTO CROMO por saco de 25 kg, enquanto os itens
// vendidos e os demais custos desta tela são calculados por kg.
const PRODUCT_UNIT_COST_OVERRIDES = Object.freeze({
  '65/1': 71.86 / 25,
})

function productUnitCost(product) {
  const code = catalogProductCode(product)
  return PRODUCT_UNIT_COST_OVERRIDES[code] ?? Number(product?.ultra_raw?.CUSTO || 0)
}

function getCategoria(produto) {
  return commercialCategory(
    produto?.commercial_classification || produto?.category || produto?.categoria ||
    produto?.line || produto?.linha || produto?.raw?.DSCGRUPO_N1 || produto?.raw?.dscgrupo_n1,
    produto?.name
  )
}

function VarBadge({ atual, anterior, invert = false }) {
  const diff = pct(atual, anterior)
  const positivo = invert ? diff <= 0 : diff >= 0

  return (
    <span className={`produtos-var ${positivo ? 'up' : 'down'}`}>
      {positivo ? <IconTrendingUp size={12} /> : <IconTrendingDown size={12} />}
      {diff >= 0 ? '+' : ''}
      {diff.toFixed(1)}% vs período ant.
    </span>
  )
}

function KpiCard({ icon: Icon, label, value, sub, atual, anterior, tone = 'neutral', invert = false }) {
  return (
    <article className={`produtos-kpi ${tone}`}>
      <div className="produtos-kpi-top">
        <div>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>

        <div className="produtos-kpi-icon">
          <Icon size={18} />
        </div>
      </div>

      {anterior !== undefined ? (
        <VarBadge atual={atual} anterior={anterior} invert={invert} />
      ) : (
        <small>{sub}</small>
      )}
    </article>
  )
}

function RankingRow({ index, title, subtitle, value, max, extra, money = false }) {
  const percent = max ? Math.max(5, (Number(value || 0) / max) * 100) : 0

  return (
    <div className="produtos-ranking-row">
      <span className="produtos-rank">{index + 1}</span>

      <div className="produtos-ranking-main">
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </div>

      <div className="produtos-ranking-bar">
        <span style={{ width: `${percent}%` }} />
      </div>

      <div className="produtos-ranking-foot">
        <strong>{money ? fmtK(value) : fmtInt(value)}</strong>
        {extra && <span>{extra}</span>}
      </div>
    </div>
  )
}

function Empty({ children = 'Sem dados para exibir' }) {
  return <div className="empty">{children}</div>
}

function ProductResultsTable({ products }) {
  const totals = products.reduce((result, product) => ({
    qty: result.qty + product.qty,
    revenue: result.revenue + product.receita,
    cost: result.cost + product.custo,
    margin: result.margin + product.margem,
  }), { qty: 0, revenue: 0, cost: 0, margin: 0 })
  const totalMarginPct = totals.revenue ? (totals.margin / totals.revenue) * 100 : 0

  return (
    <section className="produtos-card produtos-results-card" aria-labelledby="product-results-title">
      <div className="produtos-card-head">
        <div>
          <span className="produtos-eyebrow">Resultado por produto</span>
          <h3 id="product-results-title">Produtos vendidos, valores e margem</h3>
        </div>
        <small>{fmtInt(products.length)} produtos no período</small>
      </div>

      <div className="table-wrap produtos-table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Produto</th>
              <th>Categoria</th>
              <th style={{ textAlign: 'right' }}>Qtd. vendida</th>
              <th style={{ textAlign: 'right' }}>Valor vendido</th>
              <th style={{ textAlign: 'right' }}>Custo estimado</th>
              <th style={{ textAlign: 'right' }}>Margem R$</th>
              <th style={{ textAlign: 'right' }}>Margem %</th>
              <th style={{ textAlign: 'right' }}>Valor médio</th>
              <th style={{ textAlign: 'center' }}>Clientes</th>
              <th style={{ textAlign: 'right' }}>% do mix</th>
            </tr>
          </thead>
          <tbody>
            {products.length === 0 ? (
              <tr><td colSpan={11} style={{ textAlign: 'center', color: 'var(--text-faint)' }}>Nenhuma venda no período</td></tr>
            ) : products.map((product, index) => (
              <tr key={product.name}>
                <td><strong className="produtos-position">{index + 1}</strong></td>
                <td><strong>{product.name}</strong></td>
                <td><span className="produtos-pill category">{product.categoria}</span></td>
                <td style={{ textAlign: 'right' }}>{fmtInt(product.qty)}</td>
                <td style={{ textAlign: 'right' }}><strong className="produtos-money">R$ {fmt(product.receita)}</strong></td>
                <td style={{ textAlign: 'right' }}>R$ {fmt(product.custo)}</td>
                <td style={{ textAlign: 'right' }}><strong>R$ {fmt(product.margem)}</strong></td>
                <td style={{ textAlign: 'right' }}><span className={`produtos-pill ${product.margemPct >= 25 ? 'positive' : 'negative'}`}>{fmtPercent(product.margemPct)}</span></td>
                <td style={{ textAlign: 'right' }}>R$ {fmt(product.qty ? product.receita / product.qty : 0)}</td>
                <td style={{ textAlign: 'center' }}>{fmtInt(product.fazendas)}</td>
                <td style={{ textAlign: 'right' }}>{fmtPercent(product.participacao)}</td>
              </tr>
            ))}
          </tbody>
          {products.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={3}><strong>Total do período</strong></td>
                <td style={{ textAlign: 'right' }}><strong>{fmtInt(totals.qty)}</strong></td>
                <td style={{ textAlign: 'right' }}><strong>R$ {fmt(totals.revenue)}</strong></td>
                <td style={{ textAlign: 'right' }}><strong>R$ {fmt(totals.cost)}</strong></td>
                <td style={{ textAlign: 'right' }}><strong>R$ {fmt(totals.margin)}</strong></td>
                <td style={{ textAlign: 'right' }}><strong>{fmtPercent(totalMarginPct)}</strong></td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <small className="produtos-results-note">Margem estimada com o custo atual do Ultra e ajustes validados por embalagem; não representa o lucro contábil final.</small>
    </section>
  )
}

export default function Produtos() {
  const [periodo, setPeriodo] = useState('mes')
  const [mesReferencia, setMesReferencia] = useState(CURRENT_MONTH)
  const [anoReferencia, setAnoReferencia] = useState(CURRENT_YEAR)
  const [categoria, setCategoria] = useState('todos')
  const [sales, setSales] = useState([])
  const [salesAnt, setSalesAnt] = useState([])
  const [salesHistorico, setSalesHistorico] = useState([])
  const [produtos, setProdutos] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    carregarBase()
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    carregarVendas()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo, mesReferencia, anoReferencia])

  async function carregarBase() {
    const [prodRes, classRes] = await Promise.all([
      supabaseAdmin.from('erp_products').select('id,codproduto,codproduto_clas,name,class_name,unit,price,minimum_price,stock,raw,updated_at').is('inactive_date', null).order('name'),
      supabaseAdmin.from('product_commercial_classifications').select('codproduto,codproduto_clas,category'),
    ])
    const byCode = new Map((classRes.data || []).map(row => [`${row.codproduto}/${row.codproduto_clas || 1}`, row.category]))

    setProdutos((prodRes.data || []).map(product => ({
      ...product,
      active: true,
      commercial_classification: byCode.get(`${product.codproduto}/${product.codproduto_clas || 1}`) || null,
      ultra_codproduto: product.codproduto,
      ultra_codproduto_clas: product.codproduto_clas,
      ultra_raw: product.raw,
      ultra_last_sync_at: product.updated_at,
    })))
  }

  async function carregarVendas() {
    setLoading(true)

    try {
      const [ini, fim] = periodRange(periodo, anoReferencia, mesReferencia)
      const [iniAnt, fimAnt] = previousPeriodRange(periodo, anoReferencia, mesReferencia)
      const histIni = historyStart(anoReferencia, mesReferencia)
      const earliest = new Date(Math.min(iniAnt.getTime(), histIni.getTime()))

      const overview = await supabaseAdmin
        .from('management_order_overview')
        .select('*')
        .gte('sale_date', toISO(earliest))
        .lte('sale_date', toISO(fim))

      if (overview.error) throw overview.error

      const validOrders = (overview.data || []).filter(hasNetOrderValue)
      const ids = validOrders.map(row => row.id).filter(Boolean)
      let itemsById = new Map()
      if (ids.length) {
        const itemResult = await supabaseAdmin.from('sales').select('id,items,source').in('id', ids)
        if (itemResult.error) throw itemResult.error

        const salesRows = itemResult.data || []
        itemsById = new Map(salesRows.map(row => [String(row.id), parseItems(row.items)]))

        // Pedidos importados diretamente da Ultra podem trazer campos de total do
        // documento repetidos em cada item. Para a visão de produtos, a fonte
        // correta é o item fiscal: quantidade × valor unitário.
        const ultraIds = salesRows.filter(row => row.source === 'ultra').map(row => row.id)
        if (ultraIds.length) {
          const linksResult = await supabaseAdmin
            .from('sales_fiscal_links')
            .select('sale_id,fiscal_document_id')
            .in('sale_id', ultraIds)

          if (linksResult.error) throw linksResult.error

          const links = linksResult.data || []
          const fiscalIds = [...new Set(links.map(link => link.fiscal_document_id).filter(Boolean))]

          if (fiscalIds.length) {
            const fiscalItemsResult = await supabaseAdmin
              .from('fiscal_document_items')
              .select('fiscal_document_id,item_number,product_code,product_name,quantity,unit,unit_value')
              .in('fiscal_document_id', fiscalIds)
              .order('item_number')

            if (fiscalItemsResult.error) throw fiscalItemsResult.error

            const fiscalByDocument = new Map()
            ;(fiscalItemsResult.data || []).forEach(item => {
              const key = String(item.fiscal_document_id)
              if (!fiscalByDocument.has(key)) fiscalByDocument.set(key, [])
              const quantity = Number(item.quantity || 0)
              const unitPrice = Number(item.unit_value || 0)
              fiscalByDocument.get(key).push({
                product_code: item.product_code,
                productName: item.product_name,
                product_name: item.product_name,
                quantity,
                quantityKg: quantity,
                unit: item.unit,
                unitPrice,
                priceKg: unitPrice,
                subtotal: quantity * unitPrice,
                product_total: quantity * unitPrice,
                itemNumber: item.item_number,
              })
            })

            const fiscalItemsBySale = new Map()
            links.forEach(link => {
              const items = fiscalByDocument.get(String(link.fiscal_document_id)) || []
              if (!items.length) return
              const saleKey = String(link.sale_id)
              const current = fiscalItemsBySale.get(saleKey) || []
              fiscalItemsBySale.set(saleKey, [...current, ...items])
            })

            fiscalItemsBySale.forEach((items, saleId) => {
              if (items.length) itemsById.set(saleId, items)
            })
          }
        }
      }

      const pedidos = validOrders.map(row => {
        const rawItems = itemsById.get(String(row.id)) || []
        const itemTotal = rawItems.reduce((sum, item) => sum + productSubtotal(item), 0)
        const orderValue = netOrderValue(row)

        // Normaliza o rateio dos itens para o valor líquido real do pedido.
        // Evita que totais repetidos/brutos vindos do ERP inflem a visão de produtos.
        const items = rawItems.map(item => {
          const subtotal = productSubtotal(item)
          const normalizedSubtotal = itemTotal > 0 && orderValue > 0
            ? subtotal * (orderValue / itemTotal)
            : subtotal

          return {
            ...item,
            subtotal: normalizedSubtotal,
            product_total: normalizedSubtotal,
          }
        })

        return {
          ...row,
          items,
          net_order_value: orderValue,
          partner_name: row.customer_name || row.partner_name || 'Cliente não identificado',
        }
      })
      const dentro = (row, inicio, final) => row.sale_date >= toISO(inicio) && row.sale_date <= toISO(final)

      setSales(pedidos.filter(row => dentro(row, ini, fim)))
      setSalesAnt(pedidos.filter(row => dentro(row, iniAnt, fimAnt)))
      setSalesHistorico(pedidos.filter(row => row.sale_date >= toISO(histIni)))
    } catch (err) {
      console.error('Erro ao carregar produtos:', err)
      setSales([])
      setSalesAnt([])
      setSalesHistorico([])
    } finally {
      setLoading(false)
    }
  }

  const dados = useMemo(() => {
    const productByName = new Map(produtos.map(p => [productName(p).toLowerCase(), p]))
    const productByCode = new Map(produtos.map(p => [catalogProductCode(p), p]).filter(([code]) => code))

    const agregar = base => {
      const itemMap = {}

      base.forEach(sale => {
        parseItems(sale.items).forEach(item => {
          const name = productName(item)
          const produto = productByCode.get(productCode(item)) || productByName.get(String(name).toLowerCase())
          const cat = getCategoria(produto || { name, raw: item.raw })
          if (!cat) return // Embalagens e volumosos ficam fora do mix comercial.

          if (categoria !== 'todos' && String(cat).toLowerCase() !== categoria) return

          if (!itemMap[name]) {
            itemMap[name] = {
              name,
              categoria: cat,
              receita: 0,
              custo: 0,
              qty: 0,
              pedidos: 0,
              fazendasSet: new Set(),
              segmentos: {},
            }
          }

          const subtotal = productSubtotal(item)
          const qty = productQty(item)
          const unitCost = productUnitCost(produto)

          itemMap[name].receita += subtotal
          itemMap[name].custo += qty * unitCost
          itemMap[name].qty += qty
          itemMap[name].pedidos += 1

          if (sale.farm_id) itemMap[name].fazendasSet.add(sale.farm_id)

          const seg = sale.partner_name || 'Cliente não identificado'
          itemMap[name].segmentos[seg] = (itemMap[name].segmentos[seg] || 0) + subtotal
        })
      })

      return Object.values(itemMap).map(p => ({
        ...p,
        fazendas: p.fazendasSet.size,
        ticket: p.pedidos ? p.receita / p.pedidos : 0,
        margem: p.receita - p.custo,
        margemPct: p.receita ? ((p.receita - p.custo) / p.receita) * 100 : 0,
      }))
    }

    const porProduto = agregar(sales).sort((a, b) => b.receita - a.receita)
    const porProdutoAnt = agregar(salesAnt)
    const antMap = new Map(porProdutoAnt.map(p => [p.name, p]))
    const totalReceitaProdutos = porProduto.reduce((a, p) => a + p.receita, 0)
    const totalReceitaProdutosAnt = porProdutoAnt.reduce((a, p) => a + p.receita, 0)
    const totalReceita = sales.reduce((sum, sale) => sum + Number(sale.net_order_value || netOrderValue(sale) || 0), 0)
    const totalReceitaAnt = salesAnt.reduce((sum, sale) => sum + Number(sale.net_order_value || netOrderValue(sale) || 0), 0)
    const totalCusto = porProduto.reduce((a, p) => a + p.custo, 0)
    const totalMargem = totalReceita - totalCusto
    const margemPct = totalReceita ? (totalMargem / totalReceita) * 100 : 0

    const porProdutoComparado = porProduto.map(p => ({
      ...p,
      receitaAnt: antMap.get(p.name)?.receita || 0,
      variacao: pct(p.receita, antMap.get(p.name)?.receita || 0),
      participacao: totalReceita ? (p.receita / totalReceita) * 100 : 0,
    }))

    const produtosAtivos = produtos
      .filter(p => {
        const grupo = getCategoria(p)
        if (!grupo) return false
        return categoria === 'todos' || grupo.toLowerCase() === categoria
      })
      .map(p => p.name)

    const codigosComVenda = new Set(sales.flatMap(sale => parseItems(sale.items).map(productCode)).filter(Boolean))
    const nomesComVenda = new Set(porProduto.map(p => p.name.toLowerCase()))
    const semVenda = produtos
      .filter(p => produtosAtivos.includes(p.name))
      .filter(p => !codigosComVenda.has(catalogProductCode(p)) && !nomesComVenda.has(productName(p).toLowerCase()))
      .map(p => p.name)
    const totalQtd = porProduto.reduce((a, p) => a + p.qty, 0)
    const totalQtdAnt = porProdutoAnt.reduce((a, p) => a + p.qty, 0)
    const totalPedidos = porProduto.reduce((a, p) => a + p.pedidos, 0)
    const ticketMedio = totalPedidos ? totalReceita / totalPedidos : 0

    const topProduto = porProdutoComparado[0]
    const crescimento = [...porProdutoComparado]
      .filter(p => p.receitaAnt > 0)
      .sort((a, b) => b.variacao - a.variacao)
      .slice(0, 8)

    const queda = [...porProdutoComparado]
      .filter(p => p.receitaAnt > 0 && p.variacao < 0)
      .sort((a, b) => a.variacao - b.variacao)
      .slice(0, 8)

    const categoriaMap = {}
    porProduto.forEach(p => {
      if (!categoriaMap[p.categoria]) {
        categoriaMap[p.categoria] = { name: p.categoria, Receita: 0, Produtos: 0 }
      }

      categoriaMap[p.categoria].Receita += p.receita
      categoriaMap[p.categoria].Produtos += 1
    })

    const porCategoria = Object.values(categoriaMap).sort((a, b) => b.Receita - a.Receita)
    const pareto = porProdutoComparado.slice(0, 10).reduce((rows, product) => [
      ...rows,
      { ...product, Acumulado: (rows.at(-1)?.Acumulado || 0) + product.participacao },
    ], [])

    const top3 = porProduto.slice(0, 3).map(p => p.name)
    const mesesMap = {}

    salesHistorico.forEach(sale => {
      const mes = sale.sale_date?.slice(0, 7)
      if (!mes) return

      if (!mesesMap[mes]) {
        mesesMap[mes] = {
          mes,
          label: new Date(`${mes}-01T12:00:00`).toLocaleDateString('pt-BR', {
            month: 'short',
            year: '2-digit',
          }),
        }

        top3.forEach(prod => {
          mesesMap[mes][prod] = 0
        })
      }

      parseItems(sale.items).forEach(item => {
        const name = productName(item)
        if (!top3.includes(name)) return
        mesesMap[mes][name] += productSubtotal(item)
      })
    })

    const evolucaoTop = Object.values(mesesMap)
      .sort((a, b) => a.mes.localeCompare(b.mes))
      .slice(-6)

    const categoriasDisponiveis = COMMERCIAL_CATEGORIES

    return {
      porProduto: porProdutoComparado,
      totalReceita,
      totalReceitaAnt,
      totalReceitaProdutos,
      totalReceitaProdutosAnt,
      totalCusto,
      totalMargem,
      margemPct,
      totalQtd,
      totalQtdAnt,
      ticketMedio,
      topProduto,
      semVenda,
      crescimento,
      queda,
      porCategoria,
      pareto,
      evolucaoTop,
      top3,
      categoriasDisponiveis,
    }
  }, [sales, salesAnt, salesHistorico, produtos, categoria])

  const receitaMax = Math.max(...dados.porProduto.map(p => p.receita), 1)
  const qtyMax = Math.max(...dados.porProduto.map(p => p.qty), 1)
  const crescimentoMax = Math.max(...dados.crescimento.map(p => Math.abs(p.variacao)), 1)
  const quedaMax = Math.max(...dados.queda.map(p => Math.abs(p.variacao)), 1)

  function exportCSV() {
    const rows = [
      ['Produto', 'Categoria', 'Quantidade vendida', 'Valor vendido', 'Custo estimado', 'Margem R$', 'Margem %', 'Valor médio', 'Pedidos', 'Clientes únicos', '% do mix', 'Variação %'],
      ...dados.porProduto.map(p => [
        p.name,
        p.categoria,
        p.qty,
        p.receita,
        p.custo,
        p.margem,
        p.margemPct.toFixed(1),
        p.qty ? p.receita / p.qty : 0,
        p.pedidos,
        p.fazendas,
        p.participacao.toFixed(1),
        p.variacao.toFixed(1),
      ]),
    ]

    const csv = rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a')

    a.href = `data:text/csv;charset=utf-8,\uFEFF${encodeURIComponent(csv)}`
    a.download = 'performance-produtos.csv'
    a.click()
  }

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <Topbar title="Performance de Produtos" subtitle="Mix comercial por pedidos de venda, volume e giro do catálogo">
        <button className="btn btn-ghost btn-sm" onClick={exportCSV}>
          <IconDownload size={14} />
          Exportar CSV
        </button>
      </Topbar>

      <div className="page produtos-page cc-page" style={{ overflowY: 'auto' }}>
        <section className="produtos-toolbar">
          <div className="produtos-toolbar-left">
            <div className="produtos-filter-icon">
              <IconFilter size={15} />
            </div>

            <select aria-label="Categoria comercial" value={categoria} onChange={e => setCategoria(e.target.value)}>
              <option value="todos">Todas as categorias</option>
              {COMMERCIAL_CATEGORIES.map(group => <option key={group} value={group.toLowerCase()}>{group}</option>)}
            </select>

            <select value={periodo} onChange={e => setPeriodo(e.target.value)}>
              <option value="mes">Mês</option>
              <option value="trimestre">Trimestre</option>
              <option value="semestre">Semestre</option>
              <option value="ano">Ano</option>
            </select>

            <select aria-label="Mês de referência" value={mesReferencia} onChange={e => setMesReferencia(Number(e.target.value))}>
              {monthOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>

            <select aria-label="Ano de referência" value={anoReferencia} onChange={e => setAnoReferencia(Number(e.target.value))}>
              {yearOptions.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>

          <div className="produtos-toolbar-count">
            {fmtInt(dados.porProduto.length)} produtos vendidos
          </div>
        </section>

        <div className="cc-intro">
          <span className="cc-kicker">Vendas por produto</span>
          <h2>Quais produtos sustentam nossas vendas?</h2>
          <p>Veja o produto líder, o volume vendido e as categorias com maior faturamento. Rankings, histórico completo e produtos sem venda ficam disponíveis para consulta.</p>
        </div>
        <section className="produtos-hero">
          <div>
            <span className="produtos-eyebrow">Produto líder do período</span>
            <h2>{dados.topProduto?.name || 'Sem dados'}</h2>
            <small>{dados.topProduto ? `${fmtK(dados.topProduto.receita)} · ${fmtInt(dados.topProduto.qty)} kg · ${dados.topProduto.participacao.toFixed(1)}% do mix` : 'Aguardando vendas no período'}</small>
          </div>

          <div className="produtos-hero-grid">
            <div>
              <span>Valor em pedidos</span>
              <strong>{fmtK(dados.totalReceita)}</strong>
            </div>

            <div>
              <span>Volume vendido</span>
              <strong>{fmtInt(dados.totalQtd)}</strong>
            </div>

            <div>
              <span>Produtos sem giro</span>
              <strong>{fmtInt(dados.semVenda.length)}</strong>
            </div>
          </div>
        </section>

        <section className="produtos-kpi-grid cc-product-kpis">

          <KpiCard icon={IconTrendingUp} label="Margem estimada" value={fmtK(dados.totalMargem)} sub={`${dados.margemPct.toFixed(1)}% da venda; usa custos atuais e ajustes validados` } tone="success" />
          <KpiCard icon={IconReceipt} label="Custo dos produtos" value={fmtK(dados.totalCusto)} sub="quantidade pedida × custo atual" />
          <KpiCard icon={IconPackage} label="Produtos vendidos" value={fmtInt(dados.porProduto.length)} sub={`${fmtInt(produtos.length)} produtos ativos`} />

          <KpiCard icon={IconReceipt} label="Valor médio por item" value={fmtK(dados.ticketMedio)} sub="valor médio por item vendido" />

          <KpiCard icon={IconTargetArrow} label="Produto líder" value={dados.topProduto ? `${dados.topProduto.participacao.toFixed(1)}%` : '—'} sub={dados.topProduto?.name || 'sem vendas'} />
        </section>

        {loading ? (
          <Empty>Carregando produtos...</Empty>
        ) : (
          <>
            {dados.semVenda.length > 0 && (
              <section className="produtos-alerts">
                <div className="produtos-alert warning">
                  <IconAlertTriangle size={17} />
                  <span><strong>{dados.semVenda.length}</strong> produto{dados.semVenda.length > 1 ? 's' : ''} ativo{dados.semVenda.length > 1 ? 's' : ''} sem venda no período.</span>
                </div>
              </section>
            )}

            <div className="cc-insight"><strong>Leitura rápida:</strong> o ranking destaca produtos com mais vendas; a margem é uma estimativa com os custos atuais do Ultra e ajustes validados por embalagem, não o lucro contábil.</div>
            <section className="produtos-main-grid">
              <div className="produtos-card produtos-chart-card">
                <div className="produtos-card-head">
                  <div><span className="produtos-eyebrow">Concentração do mix</span><h3>Os 7 produtos com maior venda</h3></div>
                  <small>valor dos pedidos por produto</small>
                </div>

                {dados.porProduto.length > 0 ? (
                  <ResponsiveContainer width="100%" height={340}>
                    <BarChart data={dados.porProduto.slice(0,7)} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 7" horizontal={false} />
                      <XAxis type="number" tickLine={false} axisLine={false} tickFormatter={v => `R$ ${(v / 1000).toFixed(0)}k`} />
                      <YAxis type="category" dataKey="name" width={132} tickLine={false} axisLine={false} tick={{fontSize:10}} tickFormatter={value=>value.length>22?value.slice(0,21)+'…':value} />
                      <Tooltip formatter={value => [`R$ ${fmt(value)}`, 'Vendas']} />
                      <Bar dataKey="receita" name="Valor vendido" fill="var(--orange)" radius={[0,6,6,0]} maxBarSize={27}/>
                    </BarChart>
                  </ResponsiveContainer>
                ) : <Empty>Sem vendas no período</Empty>}
              </div>

              <div className="produtos-card">
                <div className="produtos-card-head">
                  <div><span className="produtos-eyebrow">Mix</span><h3>Receita por categoria</h3></div>
                </div>

                {dados.porCategoria.length > 0 ? (
                  <ResponsiveContainer width="100%" height={340}>
                    <BarChart data={dados.porCategoria} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="4 6" />
                      <XAxis dataKey="name" tickLine={false} axisLine={false} />
                      <YAxis tickLine={false} axisLine={false} tickFormatter={v => `R$ ${(v / 1000).toFixed(0)}k`} />
                      <Tooltip formatter={v => [`R$ ${fmt(v)}`, 'Receita']} />
                      <Bar dataKey="Receita" fill="var(--orange)" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <Empty>Sem categorias no período</Empty>}
              </div>
            </section>

            <details className="cc-more">
              <summary><span className="cc-summary-icon">↗</span><span className="cc-summary-text">Explorar histórico e catálogo completo<small>Evolução dos líderes, produtos em alta ou queda, tabela e itens sem venda</small></span><span className="cc-arrow">⌄</span></summary>
              <div className="cc-more-body">
            <section className="produtos-card produtos-chart-card">
              <div className="produtos-card-head">
                <div><span className="produtos-eyebrow">Tendência</span><h3>Evolução dos produtos líderes</h3></div>
                <small>{dados.top3.join(' · ') || 'sem produtos'}</small>
              </div>

              {dados.evolucaoTop.length > 0 && dados.top3.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={dados.evolucaoTop} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="produtoTop1" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--orange)" stopOpacity={0.23} /><stop offset="95%" stopColor="var(--orange)" stopOpacity={0.02} /></linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 6" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} />
                    <YAxis tickLine={false} axisLine={false} tickFormatter={v => `R$ ${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v, n) => [`R$ ${fmt(v)}`, n]} />
                    {dados.top3.map((prod, i) => (
                      <Area key={prod} type="monotone" dataKey={prod} stroke={i === 0 ? 'var(--orange)' : i === 1 ? '#242424' : '#8A8178'} strokeWidth={i === 0 ? 2.5 : 2} fill={i === 0 ? 'url(#produtoTop1)' : 'transparent'} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              ) : <Empty>Sem histórico suficiente</Empty>}
            </section>

            <section className="produtos-grid-4">
              <div className="produtos-card"><div className="produtos-card-head"><div><span className="produtos-eyebrow">Campeões</span><h3>Mais faturamento</h3></div></div>{dados.porProduto.length > 0 ? <div className="produtos-ranking">{dados.porProduto.slice(0, 8).map((p, i) => <RankingRow key={p.name} index={i} title={p.name} subtitle={`${p.categoria} · ${fmtInt(p.fazendas)} clientes`} value={p.receita} max={receitaMax} extra={`${p.participacao.toFixed(1)}% do mix`} money />)}</div> : <Empty>Sem produtos vendidos</Empty>}</div>
              <div className="produtos-card"><div className="produtos-card-head"><div><span className="produtos-eyebrow">Volume</span><h3>Mais vendidos</h3></div></div>{dados.porProduto.length > 0 ? <div className="produtos-ranking">{[...dados.porProduto].sort((a, b) => b.qty - a.qty).slice(0, 8).map((p, i) => <RankingRow key={p.name} index={i} title={p.name} subtitle={`${fmtK(p.receita)} receita`} value={p.qty} max={qtyMax} extra="kg" />)}</div> : <Empty>Sem volume vendido</Empty>}</div>
              <div className="produtos-card"><div className="produtos-card-head"><div><span className="produtos-eyebrow">Crescimento</span><h3>Produtos em alta</h3></div></div>{dados.crescimento.length > 0 ? <div className="produtos-ranking">{dados.crescimento.map((p, i) => <RankingRow key={p.name} index={i} title={p.name} subtitle={`${fmtK(p.receitaAnt)} → ${fmtK(p.receita)}`} value={Math.abs(p.variacao)} max={crescimentoMax} extra={`+${p.variacao.toFixed(1)}%`} />)}</div> : <Empty>Sem base para crescimento</Empty>}</div>
              <div className="produtos-card"><div className="produtos-card-head"><div><span className="produtos-eyebrow">Atenção</span><h3>Produtos em queda</h3></div></div>{dados.queda.length > 0 ? <div className="produtos-ranking">{dados.queda.map((p, i) => <RankingRow key={p.name} index={i} title={p.name} subtitle={`${fmtK(p.receitaAnt)} → ${fmtK(p.receita)}`} value={Math.abs(p.variacao)} max={quedaMax} extra={`${p.variacao.toFixed(1)}%`} />)}</div> : <Empty>Sem queda relevante</Empty>}</div>
            </section>

            <section className="produtos-card">
              <div className="produtos-card-head"><div><span className="produtos-eyebrow">Sem giro</span><h3>Produtos ativos sem venda no período</h3></div><small>{fmtInt(dados.semVenda.length)} produtos</small></div>
              {dados.semVenda.length === 0 ? <Empty>Todos os produtos tiveram venda no filtro atual</Empty> : <div className="produtos-sem-giro">{dados.semVenda.map(p => <span key={p}>{p}</span>)}</div>}
            </section>
              </div>
            </details>

            <ProductResultsTable products={dados.porProduto} />
          </>
        )}
      </div>
    </div>
  )
}
