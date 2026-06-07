import type { TipoAtivo } from './ativo.js';
import type { PeriodicidadeJuros } from './ativo-renda-fixa.js';
import type { TipoEvento } from './evento.js';

// =====================================================
// Previsão de pagamentos
//
// Projeção PURA das datas dos próximos pagamentos de juros de um ativo de
// renda fixa, a partir da sua cadência (periodicidadeJuros), cruzada com os
// eventos reais lançados para decidir Pago × Pendente × A receber.
//
// Tudo aqui é determinístico: a camada que chama injeta `hoje` (ISO
// YYYY-MM-DD) para manter as funções testáveis.
// =====================================================

export type StatusPagamento = 'A_RECEBER' | 'PAGO' | 'PENDENTE';

export const STATUS_PAGAMENTO_LABELS: Record<StatusPagamento, string> = {
  A_RECEBER: 'A receber',
  PAGO: 'Pago',
  PENDENTE: 'Pendente',
};

export type PagamentoPrevisto = {
  ativoId: string;
  tipoAtivo: TipoAtivo;
  codigo: string;
  nome: string;
  tipo: TipoEvento; // JUROS nos previstos; pode ser AMORTIZACAO em eventos avulsos
  data: string; // ISO YYYY-MM-DD, já ajustada para dia útil
  status: StatusPagamento;
  valor: string | null; // valor real do evento casado quando PAGO; senão null
  eventoId: string | null; // id do Evento real quando há registro; null se só previsto
};

// Subconjunto de AtivoListItem necessário para projetar pagamentos.
export type AtivoParaPrevisao = {
  id: string;
  tipo: TipoAtivo;
  codigo: string;
  nome: string;
  dataAquisicao: string; // ISO YYYY-MM-DD
  dataVencimento: string; // ISO YYYY-MM-DD
  periodicidadeJuros?: PeriodicidadeJuros | null;
};

// Subconjunto de EventoResponse usado no casamento previsto × real.
export type EventoParaMatch = {
  id: string;
  tipo: TipoEvento;
  data: string; // ISO YYYY-MM-DD
  valor: string;
};

export const PERIODO_PAGAMENTO_FILTROS = [
  'ANO_ATUAL',
  'MES_ATUAL',
  'PROXIMO_MES',
  'RECEBIDOS',
] as const;
export type PeriodoPagamentoFiltro = (typeof PERIODO_PAGAMENTO_FILTROS)[number];

export const PERIODO_PAGAMENTO_LABELS: Record<PeriodoPagamentoFiltro, string> = {
  ANO_ATUAL: 'Ano atual',
  MES_ATUAL: 'Mês atual',
  PROXIMO_MES: 'Próximo mês',
  RECEBIDOS: 'Recebidos',
};

const STEP_MESES: Record<Exclude<PeriodicidadeJuros, 'BULLET'>, number> = {
  MENSAL: 1,
  TRIMESTRAL: 3,
  SEMESTRAL: 6,
};

// Tolerância para casar um pagamento previsto a um evento real (em dias).
// Uma identificação mais robusta fica como melhoria futura.
const JANELA_MATCH_DIAS = 5;

const MESES_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
] as const;

// =====================================================
// Helpers de data — trabalham em ISO YYYY-MM-DD e usam UTC para
// dia-da-semana e diferença em dias, evitando deslocamento por fuso.
// Comparações cronológicas usam comparação de string ISO
// (lexicográfica = cronológica).
// =====================================================

function parseIso(iso: string): { y: number; m: number; d: number } {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) throw new Error(`Data ISO inválida: ${iso}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function toIso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// m em 1-12.
function diasNoMes(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// m em 1-12; soma `delta` meses preservando o ano.
function somarMeses(y: number, m: number, delta: number): { y: number; m: number } {
  const idx = m - 1 + delta;
  return { y: y + Math.floor(idx / 12), m: ((idx % 12) + 12) % 12 + 1 };
}

// Número de dias inteiros entre duas datas ISO (a - b), via UTC.
function diffDias(isoA: string, isoB: string): number {
  const a = parseIso(isoA);
  const b = parseIso(isoB);
  const ms = Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d);
  return Math.round(ms / 86_400_000);
}

// Se a data cair em sábado/domingo, empurra para a próxima segunda.
// (Só fins de semana por ora — feriados ficam para depois.)
export function proximoDiaUtil(iso: string): string {
  const { y, m, d } = parseIso(iso);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = dt.getUTCDay(); // 0 domingo .. 6 sábado
  const add = wd === 6 ? 2 : wd === 0 ? 1 : 0;
  if (add) dt.setUTCDate(dt.getUTCDate() + add);
  return toIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

// =====================================================
// Casamento previsto × real
// =====================================================

// Acha o evento de JUROS mais próximo da data prevista dentro da janela.
function casarEvento(
  data: string,
  eventos: EventoParaMatch[],
): EventoParaMatch | undefined {
  let melhor: EventoParaMatch | undefined;
  let melhorDist = Number.POSITIVE_INFINITY;
  for (const e of eventos) {
    if (e.tipo !== 'JUROS') continue;
    const dist = Math.abs(diffDias(e.data, data));
    if (dist <= JANELA_MATCH_DIAS && dist < melhorDist) {
      melhor = e;
      melhorDist = dist;
    }
  }
  return melhor;
}

// =====================================================
// Projeção
// =====================================================

export function gerarPagamentosPrevistos(
  ativo: AtivoParaPrevisao,
  hoje: string,
  eventos: EventoParaMatch[] = [],
): PagamentoPrevisto[] {
  const periodicidade = ativo.periodicidadeJuros;
  if (!periodicidade) return [];

  const venc = parseIso(ativo.dataVencimento);
  const diaAncora = venc.d;

  // Datas nominais (antes do ajuste de dia útil), ancoradas no vencimento.
  const nominais: string[] = [];
  if (periodicidade === 'BULLET') {
    nominais.push(ativo.dataVencimento);
  } else {
    const step = STEP_MESES[periodicidade];
    for (let k = 0; ; k++) {
      const { y, m } = somarMeses(venc.y, venc.m, -step * k);
      const dia = Math.min(diaAncora, diasNoMes(y, m)); // mês curto → último dia
      const iso = toIso(y, m, dia);
      if (iso < ativo.dataAquisicao) break; // retrocedeu antes de termos o ativo
      nominais.push(iso);
    }
  }

  return nominais
    .filter((iso) => iso >= ativo.dataAquisicao && iso <= ativo.dataVencimento)
    .map((iso) => {
      const data = proximoDiaUtil(iso);
      const casado = casarEvento(data, eventos);

      let status: StatusPagamento;
      let valor: string | null;
      if (casado) {
        status = 'PAGO';
        valor = casado.valor;
      } else if (data > hoje) {
        status = 'A_RECEBER';
        valor = null;
      } else {
        status = 'PENDENTE';
        valor = null;
      }

      return {
        ativoId: ativo.id,
        tipoAtivo: ativo.tipo,
        codigo: ativo.codigo,
        nome: ativo.nome,
        tipo: 'JUROS' as const,
        data,
        status,
        valor,
        eventoId: casado?.id ?? null,
      };
    });
}

// Visão por ativo (página do ativo): une os pagamentos previstos com os
// eventos reais que NÃO casaram com nenhuma data prevista (amortizações e
// juros lançados fora da grade), estes sempre como PAGO. Linhas previstas
// sem registro (Pendente/A receber) são virtuais — não existem no banco.
export function listarPagamentosDoAtivo(
  ativo: AtivoParaPrevisao,
  hoje: string,
  eventos: EventoParaMatch[] = [],
): PagamentoPrevisto[] {
  const previstos = gerarPagamentosPrevistos(ativo, hoje, eventos);
  const usados = new Set(
    previstos.map((p) => p.eventoId).filter((id): id is string => id !== null),
  );
  const avulsos: PagamentoPrevisto[] = eventos
    .filter((e) => !usados.has(e.id))
    .map((e) => ({
      ativoId: ativo.id,
      tipoAtivo: ativo.tipo,
      codigo: ativo.codigo,
      nome: ativo.nome,
      tipo: e.tipo,
      data: e.data,
      status: 'PAGO' as StatusPagamento,
      valor: e.valor,
      eventoId: e.id,
    }));
  return [...previstos, ...avulsos].sort((a, b) => b.data.localeCompare(a.data));
}

// Projeta todos os ativos e ordena por data decrescente (futuro no topo).
// `eventosPorAtivo` mapeia ativoId → eventos reais daquele ativo.
export function listarPagamentosPrevistos(
  ativos: AtivoParaPrevisao[],
  hoje: string,
  eventosPorAtivo: Record<string, EventoParaMatch[]> = {},
): PagamentoPrevisto[] {
  return ativos
    .flatMap((ativo) =>
      gerarPagamentosPrevistos(ativo, hoje, eventosPorAtivo[ativo.id] ?? []),
    )
    .sort((a, b) => b.data.localeCompare(a.data));
}

// =====================================================
// Filtros de período (aplicados sobre a data já ajustada)
// =====================================================

export function filtrarPorPeriodo(
  pagamentos: PagamentoPrevisto[],
  filtro: PeriodoPagamentoFiltro,
  hoje: string,
): PagamentoPrevisto[] {
  const { y, m } = parseIso(hoje);
  switch (filtro) {
    case 'ANO_ATUAL':
      return pagamentos.filter((p) => parseIso(p.data).y === y);
    case 'MES_ATUAL':
      return pagamentos.filter((p) => {
        const d = parseIso(p.data);
        return d.y === y && d.m === m;
      });
    case 'PROXIMO_MES': {
      const nx = somarMeses(y, m, 1);
      return pagamentos.filter((p) => {
        const d = parseIso(p.data);
        return d.y === nx.y && d.m === nx.m;
      });
    }
    case 'RECEBIDOS':
      return pagamentos.filter((p) => p.data <= hoje);
  }
}

// Rótulo resolvido para o trigger do dropdown (ex.: "Junho 2026").
export function rotuloPeriodoResolvido(
  filtro: PeriodoPagamentoFiltro,
  hoje: string,
): string {
  const { y, m } = parseIso(hoje);
  switch (filtro) {
    case 'ANO_ATUAL':
      return String(y);
    case 'MES_ATUAL':
      return `${MESES_PT[m - 1] ?? ''} ${y}`;
    case 'PROXIMO_MES': {
      const nx = somarMeses(y, m, 1);
      return `${MESES_PT[nx.m - 1] ?? ''} ${nx.y}`;
    }
    case 'RECEBIDOS':
      return PERIODO_PAGAMENTO_LABELS.RECEBIDOS;
  }
}
