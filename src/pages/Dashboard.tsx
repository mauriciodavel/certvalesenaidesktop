import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  HardHat,
  RotateCcw,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  LabelList,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";
import { exportRows, selectExportFields, type ExportFormat, type ExportRow } from "../export";
import type { DashboardData, RecordItem } from "../types";
const fmt = (n: number) => `${n.toFixed(1).replace(".", ",")}%`;
const fmtGap = (n: number) => `${n > 0 ? "+" : ""}${fmt(n)}`;
const formatServiceTime = (value: string) => {
  const yearsValue = Number(value);
  if (!Number.isFinite(yearsValue) || yearsValue < 0) return value;
  const totalMonths = Math.max(Math.round(yearsValue * 12), 0);
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (!years) return `${totalMonths} ${totalMonths === 1 ? "mês" : "meses"}`;
  if (!months) return `${years} ${years === 1 ? "ano" : "anos"}`;
  return `${years} ${years === 1 ? "ano" : "anos"} e ${months} ${months === 1 ? "mês" : "meses"}`;
};
const OBJECT_APPROVAL_SCORE = 70;
type DashboardView = "quantitativo" | "desempenho";
const isApproved = (v: string | null | undefined) =>
  String(v ?? "")
    .toLowerCase()
    .includes("aprov");
const avg = (a: (number | null | undefined)[]) => {
  const v = a.filter(
    (x): x is number => typeof x === "number" && Number.isFinite(x),
  );
  return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0;
};
const avgOrNull = (a: (number | null | undefined)[]) => {
  const v = a.filter(
    (x): x is number => typeof x === "number" && Number.isFinite(x),
  );
  return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null;
};
const objectTitles: Record<string, string> = {
  O1: "Fundamentos de Eletricidade",
  O2: "Segurança em Instalações Elétricas",
  O3: "Acionamentos de máquinas",
  O4: "Inversor de Frequência",
  O5: "Máquinas elétricas",
  O6: "Dispositivos de Proteção de Equipamentos",
  O7: "Manobras Elétricas e Dispositivos (CCM e CJM)",
  O8: "Sistemas Auxiliares CA e CC",
  O9: "Análise de Falhas e Manutenção em Sistemas Elétricos",
  O10: "SPDA – Sistema de Proteção Contra Descargas Atmosféricas",
  O11: "Cabos elétricos",
};
const renderPieLabel = (p: { percent?: number }) =>
  `${((p.percent ?? 0) * 100).toFixed(1).replace(".", ",")}%`;
const uniqueByMatricula = (records: RecordItem[]) => [
  ...new Map(records.map((record) => [record.matricula, record])).values(),
];
const hasCompleteApplication = (record: RecordItem) =>
  Boolean(record.prova.trim()) &&
  record.nota !== null &&
  /^(aprovado|reprovado)$/i.test(String(record.resultado ?? "").trim());
const lowestAppliedScore = (items: RecordItem[]) => {
  const scores = items
    .filter(hasCompleteApplication)
    .map((record) => record.nota)
    .filter((value): value is number => value !== null);
  return scores.length ? Math.min(...scores) : null;
};
const absentFromBase = (target: RecordItem[], opposite: RecordItem[]) => {
  const targetGroups = new Map<string, RecordItem[]>();
  for (const record of target)
    targetGroups.set(record.matricula, [
      ...(targetGroups.get(record.matricula) ?? []),
      record,
    ]);
  const universe = uniqueByMatricula([...opposite, ...target]);
  return universe
    .filter(
      (person) =>
        !(targetGroups.get(person.matricula) ?? []).some(
          hasCompleteApplication,
        ),
    )
    .map((person) => (targetGroups.get(person.matricula) ?? [])[0] ?? person);
};
const summarize = (items: RecordItem[]) => ({
  total: items.length,
  approved: items.filter((x) => isApproved(x.resultado)).length,
  average: avg(items.map((x) => x.nota)),
  highest: items.length
    ? Math.max(
        ...items.map((x) => x.nota).filter((x): x is number => x !== null),
      )
    : null,
  lowest: lowestAppliedScore(items),
  difficulty: {
    facil: {
      percent: avgOrNull(items.map((x) => x.difficulty?.facil.percent)),
      points: avgOrNull(items.map((x) => x.difficulty?.facil.points)),
      max: 18,
    },
    medio: {
      percent: avgOrNull(items.map((x) => x.difficulty?.medio.percent)),
      points: avgOrNull(items.map((x) => x.difficulty?.medio.points)),
      max: 52,
    },
    dificil: {
      percent: avgOrNull(items.map((x) => x.difficulty?.dificil.percent)),
      points: avgOrNull(items.map((x) => x.difficulty?.dificil.points)),
      max: 30,
    },
  },
  scenarios: {
    cenario1: avgOrNull(items.map((x) => x.scenarios?.cenario1)),
    cenario2: avgOrNull(items.map((x) => x.scenarios?.cenario2)),
    cenario3: avgOrNull(items.map((x) => x.scenarios?.cenario3)),
    cenario4: avgOrNull(items.map((x) => x.scenarios?.cenario4)),
  },
  objects: Object.fromEntries(
    Array.from({ length: 11 }, (_, i) => {
      const k = `O${i + 1}`;
      return [k, avg(items.map((x) => x.objects[k]))];
    }),
  ),
});
const summarizeForObject = (items: RecordItem[], object: string) => {
  const summary = summarize(items);
  if (!object) return summary;
  const scores = items
    .map((record) => record.objects[object])
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return {
    ...summary,
    total: scores.length,
    approved: scores.filter((score) => score >= OBJECT_APPROVAL_SCORE).length,
    average: avg(scores),
    highest: scores.length ? Math.max(...scores) : null,
    lowest: scores.length ? Math.min(...scores) : null,
  };
};
type Filters = {
  nome: string;
  genero: string;
  lider: string;
  gerencia: string;
  idadeInicial: string;
  idadeFinal: string;
  resultado: string;
  cargo: string;
  turno: string;
  prova: string;
  tempoInicial: string;
  tempoFinal: string;
  aplicador: string;
  objeto: string;
};
const initial: Filters = {
  nome: "",
  genero: "",
  lider: "",
  gerencia: "",
  idadeInicial: "",
  idadeFinal: "",
  resultado: "",
  cargo: "",
  turno: "",
  prova: "",
  tempoInicial: "",
  tempoFinal: "",
  aplicador: "",
  objeto: "",
};
const recordExportRow = (record: RecordItem): ExportRow => ({
  "Matrícula": record.matricula,
  "Nome": record.nome,
  "Gênero": record.genero,
  "Idade": record.idade === null ? null : Math.round(record.idade),
  "Cargo": record.cargo,
  "Líder": record.lider,
  "Gerência": record.gerencia,
  "Coordenação": record.coordenacao,
  "Turno": record.turno,
  "Prova": record.prova,
  "Data de aplicação": record.dataAplicacao,
  "Nota (%)": record.nota,
  "Resultado": record.resultado,
  "Admissão": record.admissao,
  "Tempo": record.tempo,
  "Situação": record.situacao,
  "Aplicador": record.aplicador,
  ...Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`O${index + 1} (%)`, record.objects[`O${index + 1}`]])),
});
const gapExportRow = (candidate: GapCandidate): ExportRow => ({
  "Matrícula": candidate.matricula,
  "Nome": candidate.nome,
  "Gênero": candidate.genero,
  "Idade": candidate.idade === null ? null : Math.round(candidate.idade),
  "Cargo": candidate.cargo,
  "Líder": candidate.lider,
  "Gerência": candidate.gerencia,
  "Turno": candidate.turno,
  "Prova teórica": candidate.provaT,
  "Nota teórica (%)": candidate.teorica,
  "Prova prática": candidate.provaP,
  "Nota prática (%)": candidate.pratica,
  "GAP (p.p.)": candidate.gap,
  "Status": candidate.status,
});
const Card = ({
  icon,
  title,
  value,
  detail,
  tone = "blue",
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  detail: string;
  tone?: string;
  onClick?: () => void;
}) => (
  <div
    className={`kpi ${onClick ? "clickable-kpi" : ""}`}
    onClick={onClick}
    role={onClick ? "button" : undefined}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={(e) => {
      if (onClick && (e.key === "Enter" || e.key === " ")) onClick();
    }}
  >
    <div className={`kpi-icon ${tone}`}>{icon}</div>
    <div>
      <span>{title}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  </div>
);
const DifficultyCard = ({
  title,
  data,
  tone,
}: {
  title: string;
  data: { percent: number | null; points: number | null; max: number };
  tone: string;
}) => (
  <Card
    icon={<Target />}
    title={title}
    value={data.percent === null ? "—" : fmt(data.percent)}
    detail={
      data.points === null
        ? "Não disponível nesta base"
        : `${data.points.toFixed(1).replace(".", ",")} de ${data.max} pontos`
    }
    tone={tone}
  />
);
export default function Dashboard({
  mode,
  view,
}: {
  mode: "teorico" | "pratico" | "gap";
  view: DashboardView;
}) {
  const [data, setData] = useState<DashboardData | null>(null),
    [error, setError] = useState(""),
    [filters, setFilters] = useState<Filters>(initial),
    [open, setOpen] = useState(true),
    [selectedParticipant, setSelectedParticipant] = useState<string | null>(
      null,
    ),
    [absentModal, setAbsentModal] = useState(false),
    [exporting, setExporting] = useState<ExportFormat | null>(null),
    [exportError, setExportError] = useState(""),
    [exportRequest, setExportRequest] = useState<ExportFormat | null>(null),
    [selectedFields, setSelectedFields] = useState<string[]>([]);
  const dashboardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    api<DashboardData>("/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  const set = (k: keyof Filters, v: string) =>
    setFilters((f) => ({ ...f, [k]: v }));
  const objectIsAvailable = (dataset: "teorico" | "pratico", object: string) => {
    if (!data || !object) return true;
    const records = dataset === "teorico" ? data.records.theoretical : data.records.practical;
    return records.some((record) => typeof record.objects[object] === "number" && record.objects[object] !== 0);
  };
  const matches = (r: RecordItem, result?: string, dataset: "teorico" | "pratico" = mode === "teorico" ? "teorico" : "pratico") => {
    const min =
        filters.idadeInicial === "" ? null : Number(filters.idadeInicial),
      max = filters.idadeFinal === "" ? null : Number(filters.idadeFinal),
      minServiceTime = filters.tempoInicial === "" ? null : Number(filters.tempoInicial),
      maxServiceTime = filters.tempoFinal === "" ? null : Number(filters.tempoFinal),
      selectedObjectResult = filters.objeto
        ? Number(r.objects[filters.objeto]) >= OBJECT_APPROVAL_SCORE ? "Aprovado" : "Reprovado"
        : null;
    return (
      (!filters.nome ||
        r.nome
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .trim()
          .toLocaleLowerCase("pt-BR") ===
          filters.nome
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim()
            .toLocaleLowerCase("pt-BR")) &&
      (!filters.genero || r.genero === filters.genero) &&
      (!filters.lider || r.lider === filters.lider) &&
      (!filters.gerencia || r.gerencia === filters.gerencia) &&
      (!filters.cargo || r.cargo === filters.cargo) &&
      (!filters.turno || r.turno === filters.turno) &&
      (!filters.prova || r.prova === filters.prova) &&
      (!filters.aplicador || r.aplicador === filters.aplicador) &&
      (!filters.objeto || objectIsAvailable(dataset, filters.objeto)) &&
      (!filters.resultado ||
        (result ?? selectedObjectResult ?? (isApproved(r.resultado) ? "Aprovado" : "Reprovado")) ===
          filters.resultado) &&
      (min === null || (r.idade !== null && r.idade >= min)) &&
      (max === null || (r.idade !== null && r.idade <= max)) &&
      (minServiceTime === null || (r.tempo !== null && r.tempo >= minServiceTime)) &&
      (maxServiceTime === null || (r.tempo !== null && r.tempo <= maxServiceTime))
    );
  };
  const calc = useMemo(() => {
    if (!data) return null;
    const source =
        mode === "teorico" ? data.records.theoretical : data.records.practical,
      summary = summarizeForObject(source.filter((record) => matches(record)), filters.objeto),
      tMap = new Map<string, RecordItem>();
    for (const record of data.records.theoretical) {
      const prior = tMap.get(record.matricula);
      if (
        !prior ||
        String(record.dataAplicacao ?? "") > String(prior.dataAplicacao ?? "")
      )
        tMap.set(record.matricula, record);
    }
    const pairs = data.records.practical.flatMap((p) => {
      const t = tMap.get(p.matricula);
      if (!t) return [];
      if (filters.objeto && (!objectIsAvailable("teorico", filters.objeto) || !objectIsAvailable("pratico", filters.objeto))) return [];
      const status = filters.objeto
        ? Number(t.objects[filters.objeto]) >= OBJECT_APPROVAL_SCORE && Number(p.objects[filters.objeto]) >= OBJECT_APPROVAL_SCORE
          ? "Aprovado"
          : "Reprovado"
        : isApproved(t.resultado) && isApproved(p.resultado)
            ? "Aprovado"
            : "Reprovado",
        merged = {
          ...t,
          ...p,
          genero: p.genero || t.genero,
          gerencia: p.gerencia || t.gerencia,
          lider: p.lider || t.lider,
          cargo: p.cargo || t.cargo,
          idade: p.idade ?? t.idade,
        };
      return matches(merged, status, "pratico") ? [{ t, p, status, merged }] : [];
    });
    const theoretical = summarizeForObject(pairs.map((x) => x.t), filters.objeto),
      practical = summarizeForObject(pairs.map((x) => x.p), filters.objeto),
      candidates = pairs.map(({ t, p, status, merged }) => ({
        candidateKey: merged.candidateKey,
        matricula: merged.matricula,
        nome: merged.nome,
        genero: merged.genero,
        gerencia: merged.gerencia,
        lider: merged.lider,
        cargo: merged.cargo,
        idade: merged.idade,
        turno: merged.turno,
        provaT: t.prova,
        provaP: p.prova,
        teorica: filters.objeto ? (t.objects[filters.objeto] ?? 0) : (t.nota ?? 0),
        pratica: filters.objeto ? (p.objects[filters.objeto] ?? 0) : (p.nota ?? 0),
        gap: filters.objeto ? (p.objects[filters.objeto] ?? 0) - (t.objects[filters.objeto] ?? 0) : (p.nota ?? 0) - (t.nota ?? 0),
        status,
      })),
      gap = {
        matched: pairs.length,
        average: avg(candidates.map((c) => c.gap)),
        approvedBoth: candidates.filter((c) => c.status === "Aprovado").length,
        objects: Object.fromEntries(
          Array.from({ length: 11 }, (_, i) => {
            const k = `O${i + 1}`;
            return [k, practical.objects[k] - theoretical.objects[k]];
          }),
        ),
      };
    return {
      summary,
      theoretical,
      practical,
      candidates,
      gap,
      pairs,
      pairedRecords: pairs.map((x) => x.merged),
    };
  }, [data, mode, filters]);
  if (error) return <div className="empty error">{error}</div>;
  if (!data || !calc)
    return (
      <div className="loader page">
        <span />
      </div>
    );
  const isGap = mode === "gap",
    base =
      mode === "teorico" ? data.records.theoretical : data.records.practical,
    filteredBase = base.filter((record) => matches(record)),
    single = summarizeForObject(filteredBase, filters.objeto),
    theoretical = isGap
      ? calc.theoretical
      : mode === "teorico"
        ? single
        : summarizeForObject(
            data.records.theoretical.filter((record) => matches(record, undefined, "teorico")),
            filters.objeto,
          ),
    practical = isGap
      ? calc.practical
      : mode === "pratico"
        ? single
        : summarizeForObject(data.records.practical.filter((record) => matches(record, undefined, "pratico")), filters.objeto),
    objects = Array.from({ length: 11 }, (_, i) => {
      const name = `O${i + 1}`;
      const hasTheoreticalAssessment = data.records.theoretical.some((record) =>
        typeof record.objects[name] === "number" && record.objects[name] !== 0,
      );
      const hasPracticalAssessment = data.records.practical.some((record) =>
        typeof record.objects[name] === "number" && record.objects[name] !== 0,
      );
      const theoreticalValues = isGap
        ? calc.pairs.map(({ t }) => t.objects[name])
        : data.records.theoretical.filter((record) => matches(record, undefined, "teorico")).map((record) => record.objects[name]);
      const practicalValues = isGap
        ? calc.pairs.map(({ p }) => p.objects[name])
        : data.records.practical.filter((record) => matches(record, undefined, "pratico")).map((record) => record.objects[name]);
      const theoreticalValid = theoreticalValues.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
      const practicalValid = practicalValues.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
      const theoreticalAverage = hasTheoreticalAssessment ? avgOrNull(theoreticalValid) : null;
      const practicalAverage = hasPracticalAssessment ? avgOrNull(practicalValid) : null;
      return {
        name,
        Teórica: theoreticalAverage,
        Prática: practicalAverage,
        GAP: theoreticalAverage === null || practicalAverage === null ? null : practicalAverage - theoreticalAverage,
        avaliacoesTeoricas: hasTheoreticalAssessment ? theoreticalValid.length : 0,
        avaliacoesPraticas: hasPracticalAssessment ? practicalValid.length : 0,
      };
    }).filter((object) => !filters.objeto || object.name === filters.objeto),
    total = isGap ? calc.gap.matched : calc.summary.total,
    approvedCount = isGap ? calc.gap.approvedBoth : calc.summary.approved,
    active = Object.values(filters).filter(Boolean).length,
    displayRecords = isGap ? calc.pairedRecords : filteredBase,
    applicationsCount = filteredBase.filter(hasCompleteApplication).length,
    absentRecords =
      mode === "pratico"
        ? absentFromBase(
            data.records.practical,
            data.records.theoretical,
          ).filter((record) => matches(record))
        : mode === "teorico"
          ? absentFromBase(
              data.records.theoretical,
              data.records.practical,
            ).filter((record) => matches(record))
          : [],
    participantNames = [
      ...new Set(
        [...data.records.theoretical, ...data.records.practical]
          .map((record) => record.nome)
          .filter(Boolean),
      ),
    ].sort((a, b) => a.localeCompare(b, "pt-BR")),
    filterSource = mode === "gap" ? data.records.practical : base,
    aplicadorValues = [...new Set(filterSource.map((record) => record.aplicador).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    title =
      mode === "teorico"
        ? `${view === "quantitativo" ? "Resultados" : "Desempenho"} teórico`
        : mode === "pratico"
          ? `${view === "quantitativo" ? "Resultados" : "Desempenho"} prático`
          : view === "quantitativo" ? "Resultados da análise de GAP" : "Desempenho por objeto";
  const completedRecords = filters.objeto ? filteredBase : filteredBase.filter(hasCompleteApplication),
    resultTotal = isGap ? calc.candidates.length : completedRecords.length,
    resultApproved = isGap
      ? calc.candidates.filter((record) => record.status === "Aprovado").length
      : completedRecords.filter((record) => filters.objeto
        ? Number(record.objects[filters.objeto]) >= OBJECT_APPROVAL_SCORE
        : isApproved(record.resultado)).length,
    distributionTotal = view === "quantitativo" ? resultTotal : total,
    distributionApproved = view === "quantitativo" ? resultApproved : approvedCount,
    objectsWithoutPracticalAssessment = objects.filter((object) => object.avaliacoesPraticas === 0),
    objectResults = objects.map(({ name, avaliacoesTeoricas, avaliacoesPraticas }) => {
      if (isGap) {
        if (!avaliacoesTeoricas || !avaliacoesPraticas)
          return { name, Aprovados: 0, Reprovados: 0 };
        const eligible = calc.pairs.filter(({ t, p }) => t.objects[name] !== null && p.objects[name] !== null);
        const approved = eligible.filter(({ t, p }) => Number(t.objects[name]) >= OBJECT_APPROVAL_SCORE && Number(p.objects[name]) >= OBJECT_APPROVAL_SCORE).length;
        return { name, Aprovados: approved, Reprovados: eligible.length - approved };
      }
      if ((mode === "pratico" && !avaliacoesPraticas) || (mode === "teorico" && !avaliacoesTeoricas))
        return { name, Aprovados: 0, Reprovados: 0 };
      const eligible = filteredBase.filter((record) => record.objects[name] !== null && record.objects[name] !== undefined);
      const approved = eligible.filter((record) => Number(record.objects[name]) >= OBJECT_APPROVAL_SCORE).length;
      return { name, Aprovados: approved, Reprovados: eligible.length - approved };
    }),
    quantitativeGapObjects = objects.map(({ name, avaliacoesTeoricas, avaliacoesPraticas }) => {
      if (!avaliacoesTeoricas || !avaliacoesPraticas)
        return { name, Teórica: null, Prática: null, GAP: null, pareados: 0 };
      const paired = calc.pairs.filter(({ t, p }) =>
        typeof t.objects[name] === "number" && typeof p.objects[name] === "number",
      );
      const theoreticalApproved = paired.filter(({ t }) => Number(t.objects[name]) >= OBJECT_APPROVAL_SCORE).length;
      const practicalApproved = paired.filter(({ p }) => Number(p.objects[name]) >= OBJECT_APPROVAL_SCORE).length;
      return {
        name,
        Teórica: theoreticalApproved,
        Prática: practicalApproved,
        GAP: practicalApproved - theoreticalApproved,
        pareados: paired.length,
      };
    });
  const rankedObjectEntries = (filters.objeto
      ? [[filters.objeto, calc.summary.objects[filters.objeto] ?? 0]]
      : Object.entries(calc.summary.objects)) as Array<[string, number]>,
    bestObject = [...rankedObjectEntries].sort((a, b) => b[1] - a[1])[0],
    worstObject = [...rankedObjectEntries].sort((a, b) => a[1] - b[1])[0];
  const exportData = isGap
      ? calc.candidates.map(gapExportRow)
      : filteredBase.map(recordExportRow),
    availableFields = exportData.length ? Object.keys(exportData[0]) : [],
    exportName = `certifica-vale-${mode}-${new Date().toISOString().slice(0, 10)}`;
  const recommendedPdfFields = isGap
    ? ["Matrícula", "Nome", "Gerência", "Nota teórica (%)", "Nota prática (%)", "GAP (p.p.)", "Status"]
    : ["Matrícula", "Nome", "Gerência", "Prova", "Nota (%)", "Resultado"];
  function requestExport(format: ExportFormat) {
    setExportError("");
    setSelectedFields(format === "pdf" ? recommendedPdfFields.filter(field => availableFields.includes(field)) : availableFields);
    setExportRequest(format);
  }
  async function handleExport(format: ExportFormat) {
    if (!selectedFields.length) return;
    setExporting(format);
    setExportError("");
    setExportRequest(null);
    try {
      const charts = format === "pdf"
        ? Array.from(dashboardRef.current?.querySelectorAll<HTMLElement>("[data-export-chart]") ?? []).map(element => ({
            element,
            title: element.dataset.exportTitle || "Gráfico",
            wide: element.dataset.exportWide === "true",
          }))
        : [];
      await exportRows(format, selectExportFields(exportData, selectedFields), title, exportName, charts);
    } catch (exportFailure) {
      setExportError((exportFailure as Error).message);
    } finally {
      setExporting(null);
    }
  }
  return (
    <div className="dashboard" ref={dashboardRef}>
      <header className="page-header">
        <div>
          <span className="eyebrow">PAINEL DE CERTIFICAÇÃO</span>
          <h1>{title}</h1>
          <p>
            {view === "quantitativo"
              ? "Quantitativo de participantes aprovados e reprovados"
              : isGap
                ? "Comparativo percentual teórico vs. prático"
                : "Médias e percentuais de desempenho"}
          </p>
        </div>
        <div className="page-actions">
          <div className="export-actions" aria-label="Exportar dados filtrados">
            <span><Download />Exportar</span>
            <button onClick={() => requestExport("csv")} disabled={Boolean(exporting) || !exportData.length}>CSV</button>
            <button onClick={() => requestExport("xlsx")} disabled={Boolean(exporting) || !exportData.length}><FileSpreadsheet />Excel</button>
            <button onClick={() => requestExport("pdf")} disabled={Boolean(exporting) || !exportData.length}><FileText />PDF</button>
          </div>
          <button
            className={`filter-toggle ${active ? "active" : ""}`}
            onClick={() => setOpen(!open)}
          >
            <Filter />
            Filtros{active > 0 && <b>{active}</b>}
          </button>
        </div>
      </header>
      {exportError && <div className="alert error export-error">{exportError}</div>}
      {open && (
        <section className="filter-panel panel">
          <div className="filter-panel-head">
            <div>
              <h3>Filtros</h3>
              <p>Indicadores, gráficos e tabela respondem à seleção.</p>
            </div>
            <button onClick={() => setFilters(initial)} disabled={!active}>
              <RotateCcw />
              Limpar filtros
            </button>
          </div>
          <div className="filter-grid">
            <label className="name-filter">
              Nome completo
              <input
                type="search"
                value={filters.nome}
                onChange={(e) => set("nome", e.target.value)}
                placeholder="Digite o nome do participante"
                autoComplete="off"
                list="participant-names"
              />
              <datalist id="participant-names">
                {participantNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>
            <Select
              label="Gênero"
              value={filters.genero}
              values={data.filters.generos}
              all="Todos"
              onChange={(v) => set("genero", v)}
            />
            <Select
              label="Líder"
              value={filters.lider}
              values={data.filters.lideres}
              all="Todos"
              onChange={(v) => set("lider", v)}
            />
            <Select
              label="Gerência"
              value={filters.gerencia}
              values={data.filters.gerencias}
              all="Todas"
              onChange={(v) => set("gerencia", v)}
            />
            <Select
              label="Cargo"
              value={filters.cargo}
              values={data.filters.cargos}
              all="Todos"
              onChange={(v) => set("cargo", v)}
            />
            <Select
              label="Resultado"
              value={filters.resultado}
              values={["Aprovado", "Reprovado"]}
              all="Todos"
              onChange={(v) => set("resultado", v)}
            />
            <Select
              label="Turno"
              value={filters.turno}
              values={data.filters.turnos}
              all="Todos"
              onChange={(v) => set("turno", v)}
            />
            <Select
              label="Prova"
              value={filters.prova}
              values={data.filters.provas}
              all="Todas"
              onChange={(v) => set("prova", v)}
            />
            <div className="age-filter service-time-filter">
              <label>
                Tempo de Serviço (inicial)
                <input type="number" min="0" step="0.01" value={filters.tempoInicial} onChange={(e) => set("tempoInicial", e.target.value)} placeholder="0,00" />
                {filters.tempoInicial && <small>{formatServiceTime(filters.tempoInicial)}</small>}
              </label>
              <label>
                Tempo de Serviço (final)
                <input type="number" min="0" step="0.01" value={filters.tempoFinal} onChange={(e) => set("tempoFinal", e.target.value)} placeholder="10,00" />
                {filters.tempoFinal && <small>{formatServiceTime(filters.tempoFinal)}</small>}
              </label>
            </div>
            <Select
              label="Aplicador"
              value={filters.aplicador}
              values={aplicadorValues}
              all="Todos"
              onChange={(v) => set("aplicador", v)}
            />
            <Select
              label="Objeto"
              value={filters.objeto}
              values={Array.from({ length: 11 }, (_, index) => `O${index + 1}`)}
              all="Todos"
              onChange={(v) => set("objeto", v)}
            />
            <div className="age-filter">
              <label>
                Idade inicial
                <input
                  type="number"
                  min="14"
                  max="100"
                  value={filters.idadeInicial}
                  onChange={(e) => set("idadeInicial", e.target.value)}
                  placeholder="18"
                />
              </label>
              <label>
                Idade final
                <input
                  type="number"
                  min="14"
                  max="100"
                  value={filters.idadeFinal}
                  onChange={(e) => set("idadeFinal", e.target.value)}
                  placeholder="65"
                />
              </label>
            </div>
          </div>
        </section>
      )}
      <div className="result-count">
        Exibindo <strong>{total}</strong> registro{total === 1 ? "" : "s"} com
        os filtros atuais
      </div>
      <section className={view === "desempenho" && !isGap ? "performance-kpi-layout" : "kpi-grid"}>
        {view === "quantitativo" ? (
          <>
            <Card
              icon={<Users />}
              title={isGap ? "CANDIDATOS PAREADOS" : "PARTICIPANTES AVALIADOS"}
              value={String(resultTotal)}
              detail="Com resultado concluído"
              tone="teal"
            />
            <Card
              icon={<CheckCircle2 />}
              title={isGap ? "APROVADOS EM AMBAS" : "APROVADOS"}
              value={String(resultApproved)}
              detail={resultTotal ? fmt((resultApproved / resultTotal) * 100) : "0,0%"}
              tone="green"
            />
            <Card
              icon={<XCircle />}
              title="REPROVADOS"
              value={String(Math.max(resultTotal - resultApproved, 0))}
              detail={resultTotal ? fmt((Math.max(resultTotal - resultApproved, 0) / resultTotal) * 100) : "0,0%"}
              tone="orange"
            />
            <Card
              icon={<Award />}
              title="TAXA DE APROVAÇÃO"
              value={resultTotal ? fmt((resultApproved / resultTotal) * 100) : "0,0%"}
              detail="Participantes com resultado"
              tone="purple"
            />
            {!isGap && (
              <>
                <Card icon={<Users />} title="APLICAÇÕES" value={String(applicationsCount)} detail="Provas devidamente aplicadas" />
                <Card icon={<Users />} title="PARTICIPANTES AUSENTES" value={String(absentRecords.length)} detail="Clique para visualizar" tone="orange" onClick={() => setAbsentModal(true)} />
              </>
            )}
          </>
        ) : isGap ? (
          <>
            <Card
              icon={<BookOpen />}
              title="MÉDIA TEÓRICA"
              value={fmt(calc.theoretical.average)}
              detail="Candidatos filtrados"
            />
            <Card
              icon={<HardHat />}
              title="MÉDIA PRÁTICA"
              value={fmt(calc.practical.average)}
              detail="Candidatos filtrados"
              tone="cyan"
            />
            <Card
              icon={calc.gap.average >= 0 ? <TrendingUp /> : <TrendingDown />}
              title="GAP MÉDIO (P − T)"
              value={fmt(calc.gap.average)}
              detail="Diferença média"
              tone="purple"
            />
            <Card
              icon={<CheckCircle2 />}
              title="APROVADOS (AMBAS)"
              value={total ? fmt((approvedCount / total) * 100) : "0,0%"}
              detail={`${approvedCount} candidatos`}
              tone="green"
            />
            <Card
              icon={<XCircle />}
              title="REPROVADOS"
              value={
                total ? fmt(((total - approvedCount) / total) * 100) : "0,0%"
              }
              detail="Em uma ou ambas"
              tone="orange"
            />
            <Card
              icon={<Users />}
              title="CANDIDATOS PAREADOS"
              value={String(total)}
              detail="Matrícula + prova"
              tone="teal"
            />
          </>
        ) : (
          <>
            <section className="kpi-subgrid kpi-subgrid-main">
            <Card
              icon={<Users />}
              title="APLICAÇÕES"
              value={String(applicationsCount)}
              detail="Provas devidamente aplicadas"
              tone="teal"
            />
            <Card
              icon={<Users />}
              title="PARTICIPANTES AUSENTES"
              value={String(absentRecords.length)}
              detail="Pendente de aplicação — clique para visualizar"
              tone="orange"
              onClick={() => setAbsentModal(true)}
            />
            <Card
              icon={<Target />}
              title="MÉDIA GERAL"
              value={fmt(calc.summary.average)}
              detail="Nota média filtrada"
            />
            <Card
              icon={<CheckCircle2 />}
              title="APROVADOS"
              value={String(approvedCount)}
              detail={total ? fmt((approvedCount / total) * 100) : "0,0%"}
              tone="green"
            />
            <Card
              icon={<XCircle />}
              title="REPROVADOS"
              value={String(total - approvedCount)}
              detail={
                total ? fmt(((total - approvedCount) / total) * 100) : "0,0%"
              }
              tone="orange"
            />
            <div className="kpi-empty" aria-hidden="true" />
            </section>
            {mode === "teorico" ? (
              <section className="kpi-subgrid kpi-subgrid-secondary">
                <DifficultyCard
                  title="ACERTOS FÁCIL"
                  data={calc.summary.difficulty.facil}
                  tone="green"
                />
                <DifficultyCard
                  title="ACERTOS MÉDIO"
                  data={calc.summary.difficulty.medio}
                  tone="cyan"
                />
                <DifficultyCard
                  title="ACERTOS DIFÍCIL"
                  data={calc.summary.difficulty.dificil}
                  tone="purple"
                />
                <div className="kpi-empty" aria-hidden="true" />
              </section>
            ) : (
              <section className="kpi-subgrid kpi-subgrid-secondary">
                <Card
                  icon={<Target />}
                  title="CENÁRIO 1"
                  value={
                    calc.summary.scenarios.cenario1 === null
                      ? "—"
                      : fmt(calc.summary.scenarios.cenario1)
                  }
                  detail="Média de acertos"
                  tone="green"
                />
                <Card
                  icon={<Target />}
                  title="CENÁRIO 2"
                  value={
                    calc.summary.scenarios.cenario2 === null
                      ? "—"
                      : fmt(calc.summary.scenarios.cenario2)
                  }
                  detail="Média de acertos"
                  tone="cyan"
                />
                <Card
                  icon={<Target />}
                  title="CENÁRIO 3"
                  value={
                    calc.summary.scenarios.cenario3 === null
                      ? "—"
                      : fmt(calc.summary.scenarios.cenario3)
                  }
                  detail="Média de acertos"
                  tone="purple"
                />
                <Card
                  icon={<Target />}
                  title="CENÁRIO 4"
                  value={
                    calc.summary.scenarios.cenario4 === null
                      ? "—"
                      : fmt(calc.summary.scenarios.cenario4)
                  }
                  detail="Média de acertos"
                  tone="orange"
                />
              </section>
            )}
            <section className="kpi-subgrid kpi-subgrid-tertiary">
            <Card
              icon={<TrendingUp />}
              title="MAIOR NOTA"
              value={
                calc.summary.highest === null ? "—" : fmt(calc.summary.highest)
              }
              detail="Maior resultado filtrado"
              tone="green"
            />
            <Card
              icon={<TrendingDown />}
              title="MENOR NOTA"
              value={
                calc.summary.lowest === null ? "—" : fmt(calc.summary.lowest)
              }
              detail="Menor resultado filtrado"
              tone="orange"
            />
            <Card
              icon={<Award />}
              title="MELHOR OBJETO"
              value={bestObject?.[0] || "—"}
              detail={bestObject ? fmt(bestObject[1]) : "—"}
              tone="purple"
            />
            <Card
              icon={<TrendingDown />}
              title="PIOR OBJETO"
              value={worstObject?.[0] || "—"}
              detail={worstObject ? fmt(worstObject[1]) : "—"}
              tone="orange"
            />
            </section>
          </>
        )}
      </section>
      <section className="chart-grid" data-export-chart data-export-title="Indicadores por objeto e distribuição de resultados">
        <div className="panel wide">
          <div className="panel-title">
            <div>
              <h3>
                {view === "quantitativo"
                  ? "Aprovados e reprovados por objeto"
                  : isGap
                  ? "Comparativo por objeto"
                  : "Média por objeto de conhecimento"}
              </h3>
              <p>{view === "quantitativo" ? `Critério por objeto: nota mínima de ${OBJECT_APPROVAL_SCORE}%` : "Percentual médio dos registros filtrados"}</p>
            </div>
          </div>
          {view === "quantitativo" && mode === "pratico" && objectsWithoutPracticalAssessment.length > 0 && (
            <div className="gap-coverage-warning">
              <strong>Objetos não avaliados na prática:</strong>{" "}
              {objectsWithoutPracticalAssessment.map((object) => object.name).join(", ")}.
              Eles permanecem no eixo do gráfico, sem barras de aprovados ou reprovados.
            </div>
          )}
          <ResponsiveContainer width="100%" height={view === "quantitativo" && mode === "teorico" ? 360 : 300}>
            {view === "quantitativo" ? (
            <BarChart data={objectResults} barGap={3} margin={{ top: 28, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="name" tickFormatter={(name) => mode === "pratico" && objectsWithoutPracticalAssessment.some((object) => object.name === name) ? `${name}*` : name} />
              <YAxis allowDecimals={false} />
              <Tooltip formatter={(value) => [Number(value), "Participantes"]} />
              <Legend />
              <Bar dataKey="Aprovados" fill="#28b35a" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="Aprovados" position="top" />
              </Bar>
              <Bar dataKey="Reprovados" fill="#e63838" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="Reprovados" position="top" />
              </Bar>
            </BarChart>
            ) : (
            <BarChart data={objects} barGap={3}>
              <CartesianGrid strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="name" />
              <YAxis domain={[0, 100]} tickFormatter={(x) => `${x}%`} />
              <Tooltip content={<ObjectTooltip />} />
              {isGap && <Legend />}
              {isGap && (
                <Bar dataKey="Teórica" fill="#0755a6" radius={[4, 4, 0, 0]}>
                  <LabelList
                    dataKey="Teórica"
                    position="center"
                    angle={-90}
                    fill="#fff"
                    formatter={(v: unknown) => fmt(Number(v))}
                  />
                </Bar>
              )}
              <Bar
                dataKey={
                  isGap ? "Prática" : mode === "teorico" ? "Teórica" : "Prática"
                }
                fill={
                  isGap ? "#ff8a1f" : mode === "teorico" ? "#0755a6" : "#10a7b7"
                }
                radius={[4, 4, 0, 0]}
              >
                <LabelList
                  dataKey={
                    isGap
                      ? "Prática"
                      : mode === "teorico"
                        ? "Teórica"
                        : "Prática"
                  }
                  position="center"
                  angle={-90}
                  fill="#fff"
                  formatter={(v: unknown) => fmt(Number(v))}
                />
              </Bar>
            </BarChart>
            )}
          </ResponsiveContainer>
        </div>
        <div className="panel donut">
          <h3>{isGap ? "Aprovação em ambas" : "Distribuição de resultados"}</h3>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={[
                  { name: "Aprovados", value: distributionApproved },
                  {
                    name: "Reprovados",
                    value: Math.max(distributionTotal - distributionApproved, 0),
                  },
                ]}
                dataKey="value"
                innerRadius={68}
                outerRadius={95}
                paddingAngle={2}
                label={renderPieLabel}
                labelLine={false}
              >
                {["#28b35a", "#e63838"].map((c) => (
                  <Cell key={c} fill={c} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => [
                  `${value} (${distributionTotal ? fmt((Number(value) / distributionTotal) * 100) : "0,0%"})`,
                  "Participantes",
                ]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="donut-legend">
            <span>
              <i className="green" />
              Aprovados{" "}
              <b>
                {distributionApproved} (
                {distributionTotal ? fmt((distributionApproved / distributionTotal) * 100) : "0,0%"})
              </b>
            </span>
            <span>
              <i className="red" />
              Reprovados{" "}
              <b>
                {Math.max(distributionTotal - distributionApproved, 0)} (
                {distributionTotal
                  ? fmt((Math.max(distributionTotal - distributionApproved, 0) / distributionTotal) * 100)
                  : "0,0%"}
                )
              </b>
            </span>
          </div>
        </div>
      </section>
      {isGap && view === "desempenho" && (
        <div className="gap-analysis-grid">
          <section className="panel gap-panel" data-export-chart data-export-title="Análise de GAP por objeto">
            <div className="panel-title">
              <div>
                <h3>Análise de GAP por objeto</h3>
                <p>Prática − Teórica para os candidatos filtrados</p>
              </div>
            </div>
            {objectsWithoutPracticalAssessment.length > 0 && (
              <div className="gap-coverage-warning">
                <strong>Objetos sem avaliação prática:</strong>{" "}
                {objectsWithoutPracticalAssessment.map((object) => object.name).join(", ")}.
                O GAP desses objetos não é calculado e permanece sem barra no gráfico.
              </div>
            )}
            <ResponsiveContainer width="100%" height={380}>
              <BarChart data={objects}>
                <CartesianGrid strokeDasharray="4 4" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis tickFormatter={(x) => `${x}%`} />
                <Tooltip filterNull={false} content={<GapObjectTooltip />} />
                <Bar dataKey="GAP" minPointSize={6} radius={[4, 4, 0, 0]}>
                  {objects.map((o) => (
                    <Cell
                      key={o.name}
                      fill={o.GAP === null ? "#aab5c3" : o.GAP >= 0 ? "#8152c9" : "#e63838"}
                    />
                  ))}
                  <LabelList
                    dataKey="GAP"
                    position="top"
                    fill="#334a67"
                    formatter={(v: unknown) => v === null || v === undefined ? "—" : fmtGap(Number(v))}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </section>
          <aside className="gap-interpretation panel">
            <h3>Como interpretar</h3>
            <div>
              <i className="purple" />
              <p>
                <strong>GAP &gt; 0</strong>
                <span>Prática melhor que Teórica</span>
              </p>
            </div>
            <div>
              <i className="red" />
              <p>
                <strong>GAP &lt; 0</strong>
                <span>Prática pior que Teórica</span>
              </p>
            </div>
            <div>
              <i className="gray" />
              <p>
                <strong>Sem barra</strong>
                <span>Objeto não avaliado em uma das modalidades</span>
              </p>
            </div>
          </aside>
        </div>
      )}
      {isGap && view === "quantitativo" && (
        <div className="gap-analysis-grid">
          <section className="panel gap-panel" data-export-chart data-export-title="Análise quantitativa de GAP por objeto">
            <div className="panel-title">
              <div>
                <h3>Análise de GAP por objeto</h3>
                <p>Prática − Teórica para os candidatos filtrados</p>
              </div>
            </div>
            {objectsWithoutPracticalAssessment.length > 0 && (
              <div className="gap-coverage-warning">
                <strong>Objetos sem avaliação prática:</strong>{" "}
                {objectsWithoutPracticalAssessment.map((object) => object.name).join(", ")}.
                O GAP quantitativo desses objetos não é calculado.
              </div>
            )}
            <ResponsiveContainer width="100%" height={380}>
              <BarChart data={quantitativeGapObjects}>
                <CartesianGrid strokeDasharray="4 4" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip filterNull={false} content={<QuantitativeGapTooltip />} />
                <Bar dataKey="GAP" minPointSize={6} radius={[4, 4, 0, 0]}>
                  {quantitativeGapObjects.map((object) => (
                    <Cell key={object.name} fill={object.GAP === null ? "#aab5c3" : object.GAP >= 0 ? "#8152c9" : "#e63838"} />
                  ))}
                  <LabelList dataKey="GAP" position="top" fill="#334a67" formatter={(value: unknown) => value === null || value === undefined ? "—" : `${Number(value) > 0 ? "+" : ""}${Number(value)}`} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </section>
          <aside className="gap-interpretation panel">
            <h3>Como interpretar</h3>
            <div><i className="purple" /><p><strong>GAP &gt; 0</strong><span>Mais aprovados no objeto na prática</span></p></div>
            <div><i className="red" /><p><strong>GAP &lt; 0</strong><span>Menos aprovados no objeto na prática</span></p></div>
            <div><i className="gray" /><p><strong>Sem barra</strong><span>Objeto não avaliado em uma das modalidades</span></p></div>
          </aside>
        </div>
      )}
      <section className={`participant-grid ${isGap ? "ranking-only" : ""}`}>
        {view === "desempenho" && <ObjectRadar mode={mode} objects={objects} />}
        {isGap && view === "quantitativo" && (
          <QuantitativeObjectRadar
            objects={objectResults}
            unavailableObjects={objectsWithoutPracticalAssessment.map((object) => object.name)}
          />
        )}
        {!isGap && (
          <SortableParticipantTable
            records={displayRecords}
            selectedObject={filters.objeto}
            onSelect={(record) => setSelectedParticipant(record.candidateKey)}
          />
        )}
      </section>
      {isGap && (
        <>
          <CandidateTable
            candidates={calc.candidates}
            onSelect={(key) => setSelectedParticipant(key)}
          />
        </>
      )}
      {selectedParticipant && (
        <ParticipantModal
          data={data}
          candidateKey={selectedParticipant}
          onClose={() => setSelectedParticipant(null)}
        />
      )}
      {absentModal && (
        <AbsentParticipantsModal
          records={absentRecords}
          onClose={() => setAbsentModal(false)}
        />
      )}
      {exportRequest && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onMouseDown={event => { if (event.target === event.currentTarget) setExportRequest(null); }}>
          <div className="modal-card export-fields-modal">
            <h2>Selecionar campos</h2>
            <p>Escolha as colunas que serão incluídas no arquivo {exportRequest === "xlsx" ? "Excel" : exportRequest.toUpperCase()}.</p>
            <div className="field-selection-actions">
              <button type="button" onClick={() => setSelectedFields(availableFields)}>Selecionar todos</button>
              <button type="button" onClick={() => setSelectedFields([])}>Limpar seleção</button>
              <span>{selectedFields.length} de {availableFields.length} campos</span>
            </div>
            <div className="field-selection-grid">
              {availableFields.map(field => <label key={field}><input type="checkbox" checked={selectedFields.includes(field)} onChange={event => setSelectedFields(current => event.target.checked ? [...current, field] : current.filter(item => item !== field))}/><span>{field}</span></label>)}
            </div>
            {exportRequest === "pdf" && <div className="info export-info">Os gráficos serão incluídos antes da tabela. O ranking longo será dividido em páginas.</div>}
            <div className="modal-actions"><button type="button" onClick={() => setExportRequest(null)}>Cancelar</button><button className="primary" disabled={!selectedFields.length} onClick={() => handleExport(exportRequest)}>Exportar {exportRequest === "xlsx" ? "Excel" : exportRequest.toUpperCase()}</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
function Select({
  label,
  value,
  values,
  all,
  formatValue = (value) => value,
  onChange,
}: {
  label: string;
  value: string;
  values: string[];
  all: string;
  formatValue?: (value: string) => string;
  onChange: (v: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {values.map((x) => (
          <option key={x} value={x}>{formatValue(x)}</option>
        ))}
      </select>
    </label>
  );
}

function ObjectTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <strong>
        {label} — {objectTitles[label ?? ""]}
      </strong>
      {payload.map((item) => (
        <span key={item.name}>
          <i style={{ background: item.color }} />
          {item.name}: <b>{fmt(Number(item.value))}</b>
        </span>
      ))}
    </div>
  );
}

function GapObjectTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{
    payload: {
      name: string;
      GAP: number | null;
      avaliacoesTeoricas: number;
      avaliacoesPraticas: number;
    };
  }>;
}) {
  const object = payload?.[0]?.payload;
  if (!active || !object) return null;
  return (
    <div className="chart-tooltip">
      <strong>{object.name} — {objectTitles[object.name]}</strong>
      <span>Avaliações teóricas: <b>{object.avaliacoesTeoricas}</b></span>
      <span>Avaliações práticas: <b>{object.avaliacoesPraticas}</b></span>
      <span>GAP: <b>{object.GAP === null ? "Não calculável" : fmtGap(object.GAP)}</b></span>
    </div>
  );
}

function QuantitativeGapTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{
    payload: {
      name: string;
      Teórica: number | null;
      Prática: number | null;
      GAP: number | null;
      pareados: number;
    };
  }>;
}) {
  const object = payload?.[0]?.payload;
  if (!active || !object) return null;
  return (
    <div className="chart-tooltip">
      <strong>{object.name} — {objectTitles[object.name]}</strong>
      <span>Aprovados na teórica: <b>{object.Teórica ?? "Não avaliado"}</b></span>
      <span>Aprovados na prática: <b>{object.Prática ?? "Não avaliado"}</b></span>
      <span>Participantes pareados: <b>{object.pareados}</b></span>
      <span>GAP quantitativo: <b>{object.GAP === null ? "Não calculável" : `${object.GAP > 0 ? "+" : ""}${object.GAP}`}</b></span>
    </div>
  );
}

const participantColumns: Array<{ key: keyof RecordItem; label: string }> = [
  { key: "prova", label: "Prova" },
  { key: "matricula", label: "Matrícula" },
  { key: "nome", label: "Nome Completo" },
  { key: "idade", label: "Idade" },
  { key: "cargo", label: "Cargo" },
  { key: "gerencia", label: "Gerência" },
  { key: "coordenacao", label: "Coordenação" },
  { key: "lider", label: "Líder" },
  { key: "turno", label: "Letra do Turno" },
  { key: "admissao", label: "Admissão" },
  { key: "tempo", label: "Tempo" },
  { key: "genero", label: "Gênero" },
  { key: "dataAplicacao", label: "Data Aplicação" },
  { key: "situacao", label: "Situação" },
  { key: "aplicador", label: "Aplicador" },
];
function displayValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number")
    return Number.isInteger(value)
      ? String(value)
      : value.toFixed(1).replace(".", ",");
  return String(value);
}
function SortableParticipantTable({
  records,
  selectedObject,
  onSelect,
}: {
  records: RecordItem[];
  selectedObject: string;
  onSelect: (record: RecordItem) => void;
}) {
  const [sort, setSort] = useState<keyof RecordItem>("nome"),
    [direction, setDirection] = useState<"asc" | "desc">("asc");
  const sorted = useMemo(
    () =>
      [...records].sort((a, b) => {
        const x = a[sort],
          y = b[sort];
        if (x === null || x === undefined) return 1;
        if (y === null || y === undefined) return -1;
        const result =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y), "pt-BR", { numeric: true });
        return direction === "asc" ? result : -result;
      }),
    [records, sort, direction],
  );
  const change = (key: keyof RecordItem) => {
    if (sort === key) setDirection((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSort(key);
      setDirection("asc");
    }
  };
  return (
    <section className="panel table-panel participant-table">
      <div className="panel-title">
        <div>
          <h3>Dados dos participantes</h3>
          <p>{records.length} registros conforme os filtros</p>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {participantColumns.map((c) => (
                <th key={c.key}>
                  <button onClick={() => change(c.key)}>
                    {c.label}
                    <ArrowUpDown />
                  </button>
                </th>
              ))}
              {selectedObject && <><th>{selectedObject} (%)</th><th>Resultado no objeto</th></>}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr
                key={r.candidateKey}
                className="clickable-row"
                onClick={() => onSelect(r)}
                title="Abrir detalhes do participante"
              >
                {participantColumns.map((c) => (
                  <td key={c.key}>{displayValue(r[c.key])}</td>
                ))}
                {selectedObject && <><td>{fmt(Number(r.objects[selectedObject] ?? 0))}</td><td><span className={`status ${Number(r.objects[selectedObject]) >= OBJECT_APPROVAL_SCORE ? "approved" : "rejected"}`}>{Number(r.objects[selectedObject]) >= OBJECT_APPROVAL_SCORE ? "Aprovado" : "Reprovado"}</span></td></>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
function ObjectRadar({
  mode,
  objects,
}: {
  mode: "teorico" | "pratico" | "gap";
  objects: Array<Record<string, string | number | null>>;
}) {
  return (
    <section className="panel ranking-panel" data-export-chart data-export-title="Desempenho por objeto">
      <div className="panel-title">
        <div>
          <h3>Desempenho por objeto</h3>
          <p>Perfil percentual médio nos objetos selecionados</p>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={430}>
        <RadarChart data={objects} outerRadius="72%">
          <PolarGrid />
          <PolarAngleAxis dataKey="name" />
          <PolarRadiusAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} />
          <Tooltip content={<ObjectTooltip />} />
          {mode !== "pratico" && (
            <Radar name="Teórica" dataKey="Teórica" stroke="#0755a6" fill="#0755a6" fillOpacity={0.28} />
          )}
          {mode !== "teorico" && (
            <Radar name="Prática" dataKey="Prática" stroke="#ff8a1f" fill="#ff8a1f" fillOpacity={0.2} />
          )}
          {mode === "gap" && <Legend />}
        </RadarChart>
      </ResponsiveContainer>
    </section>
  );
}
function QuantitativeObjectRadar({
  objects,
  unavailableObjects,
}: {
  objects: Array<{ name: string; Aprovados: number; Reprovados: number }>;
  unavailableObjects: string[];
}) {
  return (
    <section className="panel ranking-panel" data-export-chart data-export-title="Quantitativo por objeto">
      <div className="panel-title">
        <div>
          <h3>Desempenho por objeto</h3>
          <p>Quantidade de aprovados e reprovados nos objetos selecionados</p>
        </div>
      </div>
      {unavailableObjects.length > 0 && (
        <div className="gap-coverage-warning">
          <strong>Sem avaliação prática:</strong> {unavailableObjects.join(", ")}.
          Esses objetos permanecem no eixo, sem quantitativos.
        </div>
      )}
      <ResponsiveContainer width="100%" height={430}>
        <RadarChart data={objects} outerRadius="72%">
          <PolarGrid />
          <PolarAngleAxis dataKey="name" />
          <PolarRadiusAxis allowDecimals={false} />
          <Tooltip formatter={(value) => [Number(value), "Participantes"]} />
          <Radar name="Aprovados" dataKey="Aprovados" stroke="#28b35a" fill="#28b35a" fillOpacity={0.28} />
          <Radar name="Reprovados" dataKey="Reprovados" stroke="#e63838" fill="#e63838" fillOpacity={0.18} />
          <Legend />
        </RadarChart>
      </ResponsiveContainer>
    </section>
  );
}
function ParticipantRanking({
  mode,
  records,
  candidates,
  onSelect,
}: {
  mode: "teorico" | "pratico" | "gap";
  records: RecordItem[];
  candidates: GapCandidate[];
  onSelect: (key: string) => void;
}) {
  const ranked = (
    mode === "gap"
      ? [...candidates]
      : records.map(
          (record) =>
            ({
              candidateKey: record.candidateKey,
              nome: record.nome,
              teorica: mode === "teorico" ? (record.nota ?? 0) : 0,
              pratica: mode === "pratico" ? (record.nota ?? 0) : 0,
              status: isApproved(record.resultado) ? "Aprovado" : "Reprovado",
            }) as GapCandidate,
        )
  ).sort((a, b) =>
    mode === "teorico"
      ? b.teorica - a.teorica
      : mode === "pratico"
        ? b.pratica - a.pratica
        : Math.max(b.teorica, b.pratica) - Math.max(a.teorica, a.pratica),
  );
  const width = Math.max(1100, ranked.length * 62);
  return (
    <section className="panel ranking-panel">
      <div className="panel-title">
        <div>
          <h3>Notas por participante</h3>
          <p>Da maior para a menor — clique em uma barra para ver detalhes</p>
        </div>
      </div>
      <div className="ranking-scroll">
        <div style={{ width }} data-export-chart data-export-title="Notas por participante" data-export-wide="true">
          <BarChart
            width={width}
            height={mode === "gap" ? 570 : 430}
            data={ranked}
            margin={{ top: 25, right: 12, left: 8, bottom: 125 }}
            onClick={(state: any) => {
              const item = state?.activePayload?.[0]?.payload as
                GapCandidate | undefined;
              if (item) onSelect(item.candidateKey);
            }}
          >
            <CartesianGrid strokeDasharray="4 4" vertical={false} />
            <XAxis
              dataKey="nome"
              interval={0}
              angle={-55}
              textAnchor="end"
              height={125}
              tick={{ fontSize: 10 }}
            />
            <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
            {mode === "gap" && <Legend />}
            <Tooltip
              formatter={(v) => fmt(Number(v))}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.nome ?? ""}
            />
            {(mode === "gap" || mode === "teorico") && (
              <Bar
                dataKey="teorica"
                name="Teórica"
                fill="#0755a6"
                cursor="pointer"
                radius={[4, 4, 0, 0]}
              >
                {ranked.map((r) => (
                  <Cell
                    key={r.candidateKey}
                    stroke={r.status === "Aprovado" ? "#1b9b54" : "#d92f2f"}
                    strokeWidth={3}
                  />
                ))}
                <LabelList
                  dataKey="teorica"
                  position="center"
                  angle={-90}
                  formatter={(v: unknown) => fmt(Number(v))}
                  fill="#fff"
                  fontSize={10}
                />
              </Bar>
            )}
            {(mode === "gap" || mode === "pratico") && (
              <Bar
                dataKey="pratica"
                name="Prática"
                fill="#ff8a1f"
                cursor="pointer"
                radius={[4, 4, 0, 0]}
              >
                {ranked.map((r) => (
                  <Cell
                    key={r.candidateKey}
                    stroke={r.status === "Aprovado" ? "#1b9b54" : "#d92f2f"}
                    strokeWidth={3}
                  />
                ))}
                <LabelList
                  dataKey="pratica"
                  position="center"
                  angle={-90}
                  formatter={(v: unknown) => fmt(Number(v))}
                  fill="#fff"
                  fontSize={10}
                />
              </Bar>
            )}
          </BarChart>
        </div>
      </div>
    </section>
  );
}

type GapCandidate = {
  candidateKey: string;
  matricula: string;
  nome: string;
  genero: string | null;
  idade: number | null;
  cargo: string | null;
  lider: string | null;
  gerencia: string | null;
  turno: string | null;
  provaT: string;
  provaP: string;
  teorica: number;
  pratica: number;
  gap: number;
  status: string;
};
function SortHeader({
  label,
  field,
  onSort,
}: {
  label: string;
  field: keyof GapCandidate;
  onSort: (field: keyof GapCandidate) => void;
}) {
  return (
    <th>
      <button onClick={() => onSort(field)}>
        {label}
        <ArrowUpDown />
      </button>
    </th>
  );
}
function CandidateTable({
  candidates,
  onSelect,
}: {
  candidates: GapCandidate[];
  onSelect: (key: string) => void;
}) {
  const [sort, setSort] = useState<keyof GapCandidate>("nome"),
    [direction, setDirection] = useState<"asc" | "desc">("asc"),
    [page, setPage] = useState(1);
  const sorted = useMemo(
    () =>
      [...candidates].sort((a, b) => {
        const x = a[sort],
          y = b[sort];
        const result =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x ?? "").localeCompare(String(y ?? ""), "pt-BR", {
                numeric: true,
              });
        return direction === "asc" ? result : -result;
      }),
    [candidates, sort, direction],
  );
  const pageSize = 100,
    pageCount = Math.max(Math.ceil(sorted.length / pageSize), 1),
    currentPage = Math.min(page, pageCount),
    firstRecord = sorted.length ? (currentPage - 1) * pageSize + 1 : 0,
    lastRecord = Math.min(currentPage * pageSize, sorted.length),
    visibleCandidates = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => setPage(1), [candidates, sort, direction]);
  const change = (key: keyof GapCandidate) => {
    if (sort === key) setDirection((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSort(key);
      setDirection("asc");
    }
  };
  return (
    <section className="panel table-panel">
      <div className="panel-title">
        <div>
          <h3>Desempenho dos candidatos</h3>
          <p>{candidates.length} registros pareados e filtrados · exibindo {firstRecord}–{lastRecord}</p>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <SortHeader label="Matrícula" field="matricula" onSort={change} />
              <SortHeader label="Nome" field="nome" onSort={change} />
              <SortHeader label="Gênero" field="genero" onSort={change} />
              <SortHeader label="Idade" field="idade" onSort={change} />
              <SortHeader label="Cargo" field="cargo" onSort={change} />
              <SortHeader label="Líder" field="lider" onSort={change} />
              <SortHeader label="Gerência" field="gerencia" onSort={change} />
              <SortHeader label="Turno" field="turno" onSort={change} />
              <SortHeader label="Prova T" field="provaT" onSort={change} />
              <SortHeader label="Nota T" field="teorica" onSort={change} />
              <SortHeader label="Prova P" field="provaP" onSort={change} />
              <SortHeader label="Nota P" field="pratica" onSort={change} />
              <SortHeader label="GAP" field="gap" onSort={change} />
              <SortHeader label="Status" field="status" onSort={change} />
            </tr>
          </thead>
          <tbody>
            {visibleCandidates.map((c) => (
              <tr
                key={`${c.matricula}-${c.provaT}-${c.provaP}`}
                className="clickable-row"
                onClick={() => onSelect(c.candidateKey)}
                title="Abrir detalhes do participante"
              >
                <td>{c.matricula}</td>
                <td>
                  <strong>{c.nome}</strong>
                </td>
                <td>{c.genero || "—"}</td>
                <td>{c.idade === null ? "—" : Math.round(c.idade)}</td>
                <td>{c.cargo || "—"}</td>
                <td>{c.lider || "—"}</td>
                <td>{c.gerencia || "—"}</td>
                <td>{c.turno || "—"}</td>
                <td>{c.provaT}</td>
                <td>{fmt(c.teorica)}</td>
                <td>{c.provaP}</td>
                <td>{fmt(c.pratica)}</td>
                <td className={c.gap >= 0 ? "positive" : "negative"}>
                  {c.gap >= 0 ? "+" : ""}
                  {fmt(c.gap)}
                </td>
                <td>
                  <span
                    className={`status ${c.status === "Aprovado" ? "approved" : "rejected"}`}
                  >
                    {c.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pageCount > 1 && (
        <div className="table-pagination" aria-label="Paginação da tabela de GAP">
          <button type="button" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(value - 1, 1))}>Anterior</button>
          <span>Página <strong>{currentPage}</strong> de <strong>{pageCount}</strong></span>
          <button type="button" disabled={currentPage === pageCount} onClick={() => setPage((value) => Math.min(value + 1, pageCount))}>Próxima</button>
        </div>
      )}
    </section>
  );
}
function ParticipantModal({
  data,
  candidateKey,
  onClose,
}: {
  data: DashboardData;
  candidateKey: string;
  onClose: () => void;
}) {
  const exactT = data.records.theoretical.find(
      (r) => r.candidateKey === candidateKey,
    ),
    exactP = data.records.practical.find(
      (r) => r.candidateKey === candidateKey,
    ),
    matricula = exactP?.matricula ?? exactT?.matricula,
    t =
      exactT ??
      data.records.theoretical
        .filter((r) => r.matricula === matricula)
        .sort((a, b) =>
          String(b.dataAplicacao ?? "").localeCompare(
            String(a.dataAplicacao ?? ""),
          ),
        )[0],
    p =
      exactP ??
      data.records.practical
        .filter((r) => r.matricula === matricula)
        .sort((a, b) =>
          String(b.dataAplicacao ?? "").localeCompare(
            String(a.dataAplicacao ?? ""),
          ),
        )[0],
    person = p ?? t;
  if (!person) return null;
  const objects = Array.from({ length: 11 }, (_, i) => {
    const name = `O${i + 1}`;
    return {
      name,
      Teórica: t?.objects[name] ?? 0,
      Prática: p?.objects[name] ?? 0,
    };
  });
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="participant-modal">
        <button className="modal-close" onClick={onClose} aria-label="Fechar">
          ×
        </button>
        <div className="modal-heading">
          <span className="eyebrow">DETALHES DO PARTICIPANTE</span>
          <h2>{person.nome}</h2>
          <p>
            {person.matricula} · Teórica {t?.prova ?? "—"} · Prática{" "}
            {p?.prova ?? "—"}
          </p>
        </div>
        <div className="modal-score-cards">
          <article>
            <span>Nota teórica</span>
            <strong>{fmt(t?.nota ?? 0)}</strong>
            <small>{t?.resultado ?? "Sem resultado"}</small>
          </article>
          <article>
            <span>Nota prática</span>
            <strong>{fmt(p?.nota ?? 0)}</strong>
            <small>{p?.resultado ?? "Sem resultado"}</small>
          </article>
        </div>
        <div className="modal-grid">
          <section className="panel">
            <h3>Dados do participante</h3>
            <dl className="modal-data">
              <div>
                <dt>Idade</dt>
                <dd>
                  {person.idade === null ? "—" : Math.round(person.idade)}
                </dd>
              </div>
              <div>
                <dt>Cargo</dt>
                <dd>{person.cargo ?? "—"}</dd>
              </div>
              <div>
                <dt>Gerência</dt>
                <dd>{person.gerencia ?? "—"}</dd>
              </div>
              <div>
                <dt>Coordenação</dt>
                <dd>{person.coordenacao ?? "—"}</dd>
              </div>
              <div>
                <dt>Líder</dt>
                <dd>{person.lider ?? "—"}</dd>
              </div>
              <div>
                <dt>Turno</dt>
                <dd>{person.turno ?? "—"}</dd>
              </div>
            </dl>
          </section>
          <section className="panel">
            <h3>Notas gerais</h3>
            <ResponsiveContainer width="100%" height={230}>
              <BarChart
                data={[
                  {
                    name: "Notas",
                    Teórica: t?.nota ?? 0,
                    Prática: p?.nota ?? 0,
                  },
                ]}
              >
                <CartesianGrid strokeDasharray="4 4" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                <Tooltip formatter={(v) => fmt(Number(v))} />
                <Legend />
                <Bar dataKey="Teórica" fill="#0755a6">
                  <LabelList
                    dataKey="Teórica"
                    position="center"
                    angle={-90}
                    fill="#fff"
                    formatter={(v: unknown) => fmt(Number(v))}
                  />
                </Bar>
                <Bar dataKey="Prática" fill="#ff8a1f">
                  <LabelList
                    dataKey="Prática"
                    position="center"
                    angle={-90}
                    fill="#fff"
                    formatter={(v: unknown) => fmt(Number(v))}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </section>
        </div>
        <section className="panel modal-objects">
          <h3>Resultados por objeto</h3>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={objects}>
              <CartesianGrid strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="name" />
              <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
              <Tooltip content={<ObjectTooltip />} />
              <Legend />
              <Bar dataKey="Teórica" fill="#0755a6">
                <LabelList
                  dataKey="Teórica"
                  position="center"
                  angle={-90}
                  fill="#fff"
                  formatter={(v: unknown) => fmt(Number(v))}
                />
              </Bar>
              <Bar dataKey="Prática" fill="#ff8a1f">
                <LabelList
                  dataKey="Prática"
                  position="center"
                  angle={-90}
                  fill="#fff"
                  formatter={(v: unknown) => fmt(Number(v))}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Objeto</th>
                  <th>Teórica</th>
                  <th>Prática</th>
                  <th>GAP</th>
                </tr>
              </thead>
              <tbody>
                {objects.map((row, i) => {
                  const tv = t?.objects[`O${i + 1}`] ?? null,
                    pv = p?.objects[`O${i + 1}`] ?? null,
                    g = tv !== null && pv !== null ? pv - tv : null;
                  return (
                    <tr key={row.name}>
                      <td>
                        <strong>
                          {row.name} — {objectTitles[row.name]}
                        </strong>
                      </td>
                      <td>{tv === null ? "—" : fmt(tv)}</td>
                      <td>{pv === null ? "—" : fmt(pv)}</td>
                      <td
                        className={
                          g === null ? "" : g >= 0 ? "positive" : "negative"
                        }
                      >
                        {g === null ? "—" : `${g >= 0 ? "+" : ""}${fmt(g)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function AbsentParticipantsModal({
  records,
  onClose,
}: {
  records: RecordItem[];
  onClose: () => void;
}) {
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="participant-modal">
        <button className="modal-close" onClick={onClose} aria-label="Fechar">
          ×
        </button>
        <div className="modal-heading">
          <span className="eyebrow">PENDÊNCIAS</span>
          <h2>Pendente de Aplicação</h2>
          <p>
            {records.length} participante{records.length === 1 ? "" : "s"} sem
            registro{records.length === 1 ? "" : "s"} na base oposta, mas
            ausente{records.length === 1 ? "" : "s"} nesta aplicação.
          </p>
        </div>
        {records.length === 0 ? (
          <div className="preview-empty">
            <CheckCircle2 />
            <strong>Nenhuma pendência encontrada</strong>
          </div>
        ) : (
          <div className="absent-list">
            {records.map((record) => (
              <div className="absent-item" key={record.candidateKey}>
                <strong>{record.matricula}</strong>
                <span>{record.nome}</span>
                <span>{record.cargo ?? "—"}</span>
                <span>{record.gerencia ?? "—"}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
