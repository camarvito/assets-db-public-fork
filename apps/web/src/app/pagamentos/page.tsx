'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueries } from '@tanstack/react-query';
import {
  Calendar,
  ChevronDown,
  Coins,
  Layers,
  Loader2,
} from 'lucide-react';
import {
  filtrarPorPeriodo,
  formatCurrencyBRL,
  formatDateBR,
  listarPagamentosPrevistos,
  PERIODO_PAGAMENTO_FILTROS,
  PERIODO_PAGAMENTO_LABELS,
  rotuloPeriodoResolvido,
  TIPO_EVENTO_LABELS,
  type EventoParaMatch,
  type PeriodoPagamentoFiltro,
  type TipoAtivo,
} from '@assets-db/shared';
import { useAtivosList } from '@/hooks/use-ativos';
import { eventoKeys, listEventos } from '@/lib/api/eventos';
import { StatusPagamentoBadge } from '@/components/StatusPagamentoBadge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const PATH_PLURAL: Record<TipoAtivo, string> = {
  CRI: 'cris',
  CRA: 'cras',
  LCI: 'lcis',
  LCA: 'lcas',
  DEB: 'debentures',
};

function hojeISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export default function PagamentosPage() {
  const router = useRouter();
  const hoje = useMemo(hojeISO, []);
  const [periodo, setPeriodo] = useState<PeriodoPagamentoFiltro>('MES_ATUAL');
  const { data: ativos, isLoading, isError, error } = useAtivosList();

  // Eventos reais por ativo, para casar previsto × pago.
  const eventoQueries = useQueries({
    queries: (ativos ?? []).map((a) => ({
      queryKey: eventoKeys.byAtivo(a.id),
      queryFn: () => listEventos(a.id),
    })),
  });
  const eventosLoading = eventoQueries.some((q) => q.isLoading);

  const pagamentos = useMemo(() => {
    if (!ativos) return [];
    const eventosPorAtivo: Record<string, EventoParaMatch[]> = {};
    ativos.forEach((a, i) => {
      eventosPorAtivo[a.id] = eventoQueries[i]?.data ?? [];
    });
    const todos = listarPagamentosPrevistos(ativos, hoje, eventosPorAtivo);
    return filtrarPorPeriodo(todos, periodo, hoje);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativos, periodo, hoje, eventoQueries.map((q) => q.dataUpdatedAt).join(',')]);

  const carregando = isLoading || (Boolean(ativos) && eventosLoading);

  return (
    <main className="container mx-auto py-10">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Meus proventos</h1>

        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Calendar className="mr-2 h-4 w-4 opacity-70" />
                {rotuloPeriodoResolvido(periodo, hoje)}
                <ChevronDown className="ml-2 h-4 w-4 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Período</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                Filtros rápidos
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={periodo}
                onValueChange={(v) => setPeriodo(v as PeriodoPagamentoFiltro)}
              >
                {PERIODO_PAGAMENTO_FILTROS.map((f) => (
                  <DropdownMenuRadioItem key={f} value={f}>
                    {PERIODO_PAGAMENTO_LABELS[f]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button variant="outline" disabled>
            <Coins className="mr-2 h-4 w-4 opacity-70" />
            Tipo de ativo
            <ChevronDown className="ml-2 h-4 w-4 opacity-70" />
          </Button>
          <Button variant="outline" disabled>
            <Layers className="mr-2 h-4 w-4 opacity-70" />
            Ativos
            <ChevronDown className="ml-2 h-4 w-4 opacity-70" />
          </Button>
        </div>
      </header>

      {carregando && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {isError && (
        <div className="rounded-md border border-destructive/50 bg-destructive/5 p-4 text-sm text-destructive">
          Erro ao carregar pagamentos:{' '}
          {error instanceof Error ? error.message : 'desconhecido'}
        </div>
      )}

      {!carregando && ativos && pagamentos.length === 0 && (
        <div className="rounded-md border border-dashed py-12 text-center">
          <p className="text-muted-foreground">
            Nenhum pagamento previsto para este período.
          </p>
        </div>
      )}

      {!carregando && ativos && pagamentos.length > 0 && (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ativo</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Data do pagamento</TableHead>
                <TableHead>Status do pagamento</TableHead>
                <TableHead className="text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagamentos.map((p) => (
                <TableRow key={`${p.ativoId}-${p.data}`}>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() =>
                        router.push(`/${PATH_PLURAL[p.tipoAtivo]}/${p.ativoId}`)
                      }
                      className="-mx-1 rounded px-1 text-left hover:bg-muted/50"
                    >
                      <div className="font-medium hover:underline">{p.nome}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {p.codigo}
                      </div>
                    </button>
                  </TableCell>
                  <TableCell>{TIPO_EVENTO_LABELS[p.tipo]}</TableCell>
                  <TableCell>{formatDateBR(p.data)}</TableCell>
                  <TableCell>
                    <StatusPagamentoBadge status={p.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    {p.valor ? (
                      formatCurrencyBRL(p.valor)
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </main>
  );
}
