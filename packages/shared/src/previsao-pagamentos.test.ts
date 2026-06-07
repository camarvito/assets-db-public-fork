import { describe, expect, it } from 'vitest';
import {
  filtrarPorPeriodo,
  gerarPagamentosPrevistos,
  listarPagamentosDoAtivo,
  listarPagamentosPrevistos,
  proximoDiaUtil,
  rotuloPeriodoResolvido,
  type AtivoParaPrevisao,
  type EventoParaMatch,
} from './previsao-pagamentos.js';

const HOJE = '2026-06-02';

function ativo(over: Partial<AtivoParaPrevisao>): AtivoParaPrevisao {
  return {
    id: 'a1',
    tipo: 'CRI',
    codigo: 'COD',
    nome: 'Ativo',
    dataAquisicao: '2024-01-01',
    dataVencimento: '2030-05-06',
    periodicidadeJuros: 'MENSAL',
    ...over,
  };
}

describe('proximoDiaUtil', () => {
  it('mantém dia útil', () => {
    expect(proximoDiaUtil('2026-06-02')).toBe('2026-06-02'); // terça
  });
  it('sábado vai para segunda', () => {
    expect(proximoDiaUtil('2026-06-06')).toBe('2026-06-08');
  });
  it('domingo vai para segunda', () => {
    expect(proximoDiaUtil('2026-06-07')).toBe('2026-06-08');
  });
  it('atravessa virada de mês', () => {
    expect(proximoDiaUtil('2026-05-31')).toBe('2026-06-01'); // domingo → segunda
  });
});

describe('gerarPagamentosPrevistos — grade', () => {
  it('ignora ativo sem periodicidade', () => {
    expect(gerarPagamentosPrevistos(ativo({ periodicidadeJuros: null }), HOJE)).toEqual([]);
  });

  it('mensal: ocorrência de junho/2026 cai no sábado e vira segunda 08, status A receber', () => {
    const pgs = gerarPagamentosPrevistos(ativo({}), HOJE);
    const junho = pgs.filter((p) => p.data.startsWith('2026-06'));
    expect(junho).toHaveLength(1);
    expect(junho[0]?.data).toBe('2026-06-08');
    expect(junho[0]?.status).toBe('A_RECEBER');
    expect(junho[0]?.tipo).toBe('JUROS');
    expect(junho[0]?.tipoAtivo).toBe('CRI');
    expect(junho[0]?.valor).toBeNull();
  });

  it('não gera pagamento antes da aquisição nem depois do vencimento', () => {
    const pgs = gerarPagamentosPrevistos(
      ativo({ dataAquisicao: '2026-01-01', dataVencimento: '2026-04-06' }),
      HOJE,
    );
    expect(pgs).toHaveLength(4); // jan, fev, mar, abr (dia 06)
    expect(pgs.every((p) => p.data >= '2026-01-01')).toBe(true);
    expect(pgs.every((p) => p.data <= proximoDiaUtil('2026-04-06'))).toBe(true);
  });

  it('BULLET: pagamento único no vencimento', () => {
    const pgs = gerarPagamentosPrevistos(
      ativo({ periodicidadeJuros: 'BULLET', dataVencimento: '2026-09-15' }),
      HOJE,
    );
    expect(pgs).toHaveLength(1);
    expect(pgs[0]?.data).toBe('2026-09-15'); // terça
    expect(pgs[0]?.status).toBe('A_RECEBER');
  });

  it('mês curto: dia âncora 31 cai no último dia do mês', () => {
    const pgs = gerarPagamentosPrevistos(
      ativo({ dataAquisicao: '2026-06-01', dataVencimento: '2026-08-31' }),
      HOJE,
    );
    expect(pgs.some((p) => p.data === '2026-06-30')).toBe(true); // junho não tem 31
  });

  it('trimestral e semestral ancoram no vencimento', () => {
    const tri = gerarPagamentosPrevistos(
      ativo({ periodicidadeJuros: 'TRIMESTRAL', dataAquisicao: '2026-01-01', dataVencimento: '2026-12-10' }),
      HOJE,
    );
    expect(tri).toHaveLength(4); // 12-10, 09-10, 06-10, 03-10

    const sem = gerarPagamentosPrevistos(
      ativo({ periodicidadeJuros: 'SEMESTRAL', dataAquisicao: '2026-01-01', dataVencimento: '2026-12-10' }),
      HOJE,
    );
    expect(sem).toHaveLength(2); // 12-10, 06-10
  });
});

describe('gerarPagamentosPrevistos — status Pago/Pendente/A receber', () => {
  // 2026-05-06 é uma data prevista passada (quarta-feira, <= hoje).
  const maio = (pgs: ReturnType<typeof gerarPagamentosPrevistos>) =>
    pgs.find((p) => p.data === '2026-05-06');

  it('passado sem evento casado → PENDENTE, sem valor', () => {
    const m = maio(gerarPagamentosPrevistos(ativo({}), HOJE));
    expect(m?.status).toBe('PENDENTE');
    expect(m?.valor).toBeNull();
  });

  it('evento de JUROS na data exata → PAGO com valor real e eventoId', () => {
    const eventos: EventoParaMatch[] = [
      { id: 'e1', tipo: 'JUROS', data: '2026-05-06', valor: '123.45' },
    ];
    const m = maio(gerarPagamentosPrevistos(ativo({}), HOJE, eventos));
    expect(m?.status).toBe('PAGO');
    expect(m?.valor).toBe('123.45');
    expect(m?.eventoId).toBe('e1');
  });

  it('evento de JUROS dentro de ±5 dias casa', () => {
    const eventos: EventoParaMatch[] = [
      { id: 'e1', tipo: 'JUROS', data: '2026-05-11', valor: '50.00' }, // +5 dias
    ];
    expect(maio(gerarPagamentosPrevistos(ativo({}), HOJE, eventos))?.status).toBe('PAGO');
  });

  it('evento de JUROS além de ±5 dias não casa → PENDENTE', () => {
    const eventos: EventoParaMatch[] = [
      { id: 'e1', tipo: 'JUROS', data: '2026-05-12', valor: '50.00' }, // +6 dias
    ];
    expect(maio(gerarPagamentosPrevistos(ativo({}), HOJE, eventos))?.status).toBe('PENDENTE');
  });

  it('evento de AMORTIZACAO não casa um pagamento de juros', () => {
    const eventos: EventoParaMatch[] = [
      { id: 'e1', tipo: 'AMORTIZACAO', data: '2026-05-06', valor: '999.00' },
    ];
    expect(maio(gerarPagamentosPrevistos(ativo({}), HOJE, eventos))?.status).toBe('PENDENTE');
  });

  it('evento casado torna PAGO mesmo no futuro', () => {
    const eventos: EventoParaMatch[] = [
      { id: 'e1', tipo: 'JUROS', data: '2026-06-08', valor: '10.00' },
    ];
    const pgs = gerarPagamentosPrevistos(ativo({}), HOJE, eventos);
    const junho = pgs.find((p) => p.data === '2026-06-08');
    expect(junho?.status).toBe('PAGO');
    expect(junho?.valor).toBe('10.00');
  });
});

describe('listarPagamentosDoAtivo (visão por ativo)', () => {
  const base = ativo({ dataAquisicao: '2026-04-01', dataVencimento: '2026-06-06' });

  it('inclui evento de AMORTIZACAO avulso como PAGO, sem duplicar o juros casado', () => {
    const eventos: EventoParaMatch[] = [
      { id: 'j1', tipo: 'JUROS', data: '2026-05-06', valor: '20.00' }, // casa com previsto 06/05
      { id: 'am1', tipo: 'AMORTIZACAO', data: '2026-05-20', valor: '500.00' }, // avulso
    ];
    const linhas = listarPagamentosDoAtivo(base, HOJE, eventos);

    const amort = linhas.filter((l) => l.tipo === 'AMORTIZACAO');
    expect(amort).toHaveLength(1);
    expect(amort[0]?.status).toBe('PAGO');
    expect(amort[0]?.valor).toBe('500.00');
    expect(amort[0]?.eventoId).toBe('am1');

    // o juros casado aparece uma vez (linha prevista PAGO), não como avulso
    const usandoJ1 = linhas.filter((l) => l.eventoId === 'j1');
    expect(usandoJ1).toHaveLength(1);
    expect(usandoJ1[0]?.tipo).toBe('JUROS');
  });

  it('linha prevista sem evento fica virtual (eventoId null)', () => {
    const linhas = listarPagamentosDoAtivo(base, HOJE, []);
    expect(linhas.length).toBeGreaterThan(0);
    expect(linhas.every((l) => l.eventoId === null)).toBe(true);
  });

  it('ordena por data decrescente', () => {
    const linhas = listarPagamentosDoAtivo(base, HOJE, [
      { id: 'am1', tipo: 'AMORTIZACAO', data: '2026-05-20', valor: '500.00' },
    ]);
    const datas = linhas.map((l) => l.data);
    expect([...datas].sort((x, y) => y.localeCompare(x))).toEqual(datas);
  });
});

describe('listarPagamentosPrevistos', () => {
  it('ordena por data decrescente (futuro no topo)', () => {
    const pgs = listarPagamentosPrevistos(
      [ativo({ id: 'a', dataAquisicao: '2026-01-01', dataVencimento: '2026-04-06' })],
      HOJE,
    );
    const datas = pgs.map((p) => p.data);
    expect([...datas].sort((x, y) => y.localeCompare(x))).toEqual(datas);
  });

  it('casa eventos por ativo via eventosPorAtivo', () => {
    const pgs = listarPagamentosPrevistos(
      [ativo({ id: 'a', dataAquisicao: '2026-04-01', dataVencimento: '2026-05-06' })],
      HOJE,
      { a: [{ id: 'e1', tipo: 'JUROS', data: '2026-05-06', valor: '77.00' }] },
    );
    const pago = pgs.find((p) => p.status === 'PAGO');
    expect(pago?.valor).toBe('77.00');
  });
});

describe('filtrarPorPeriodo', () => {
  const pgs = listarPagamentosPrevistos(
    [ativo({ dataAquisicao: '2025-06-01', dataVencimento: '2027-12-06' })],
    HOJE,
  );

  it('MES_ATUAL devolve só junho/2026', () => {
    const r = filtrarPorPeriodo(pgs, 'MES_ATUAL', HOJE);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((p) => p.data.startsWith('2026-06'))).toBe(true);
  });
  it('PROXIMO_MES devolve só julho/2026', () => {
    const r = filtrarPorPeriodo(pgs, 'PROXIMO_MES', HOJE);
    expect(r.every((p) => p.data.startsWith('2026-07'))).toBe(true);
  });
  it('ANO_ATUAL devolve só 2026', () => {
    const r = filtrarPorPeriodo(pgs, 'ANO_ATUAL', HOJE);
    expect(r.every((p) => p.data.startsWith('2026'))).toBe(true);
  });
  it('RECEBIDOS devolve só data <= hoje', () => {
    const r = filtrarPorPeriodo(pgs, 'RECEBIDOS', HOJE);
    expect(r.every((p) => p.data <= HOJE)).toBe(true);
  });
});

describe('rotuloPeriodoResolvido', () => {
  it('resolve rótulos do trigger', () => {
    expect(rotuloPeriodoResolvido('ANO_ATUAL', HOJE)).toBe('2026');
    expect(rotuloPeriodoResolvido('MES_ATUAL', HOJE)).toBe('Junho 2026');
    expect(rotuloPeriodoResolvido('PROXIMO_MES', HOJE)).toBe('Julho 2026');
    expect(rotuloPeriodoResolvido('RECEBIDOS', HOJE)).toBe('Recebidos');
  });
});
