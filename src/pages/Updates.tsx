import { useEffect, useState } from "react";
import { Check, Download, FileSpreadsheet, History, Info, UploadCloud, X } from "lucide-react";
import { api, apiResponse } from "../api";

type Comparison = { added: { key: string; nome: string; matricula: string }[]; changed: { key: string; nome: string; fields: string[] }[]; removed: { key: string; nome: string; matricula: string }[]; counts: { added: number; changed: number; removed: number; unchanged: number; total: number } };
type Log = { id: number; dataset_type: string; filename: string; added_count: number; changed_count: number; removed_count: number; unchanged_count: number; total_count: number; status: string; performed_by_name: string; created_at: string };
type DatasetType = "teorico" | "pratico";
const fieldLabels: Record<string, string> = { nome: "Nome", genero: "Gênero", gerencia: "Gerência", coordenacao: "Coordenação", turno: "Turno", dataAplicacao: "Data de aplicação", nota: "Nota", resultado: "Resultado", objects: "Objetos O1–O11" };
const updateDateFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "medium",
});

export default function Updates() {
  const [type, setType] = useState<DatasetType>("teorico");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ stagingId: string; comparison: Comparison; filename: string } | null>(null);
  const [logs, setLogs] = useState<Log[]>([]);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<DatasetType | null>(null);
  const [error, setError] = useState("");
  const load = () => api<Log[]>("/updates").then(setLogs);
  useEffect(() => { load().catch((failure) => setError(failure.message)); }, []);

  async function analyze() {
    if (!file) return;
    setBusy(true); setError("");
    try {
      const form = new FormData(); form.append("type", type); form.append("file", file);
      const response = await apiResponse("/uploads/preview", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setPreview({ stagingId: body.previewId, comparison: body.comparison, filename: body.filename });
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  async function confirm() {
    if (!preview) return;
    setBusy(true);
    try { await api(`/uploads/${preview.stagingId}/commit`, { method: "POST" }); setPreview(null); setFile(null); await load(); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  async function downloadLatest(dataset: DatasetType) {
    setDownloading(dataset); setError("");
    try {
      const response = await apiResponse(`/uploads/latest/${dataset}/download`);
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error || "Não foi possível baixar a planilha."); }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") || "";
      const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
      const filename = encodedName ? decodeURIComponent(encodedName) : dataset === "teorico" ? "Base_Teórica.xlsx" : "Base_Prática.xlsx";
      const url = URL.createObjectURL(blob), anchor = document.createElement("a");
      anchor.href = url; anchor.download = filename; document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
    } catch (failure) { setError((failure as Error).message); }
    finally { setDownloading(null); }
  }

  return <div className="dashboard">
    <header className="page-header"><div><span className="eyebrow">GESTÃO DE DADOS</span><h1>Atualização das bases</h1><p>Compare as alterações antes de publicar uma nova versão.</p></div><div className="latest-downloads"><span>Baixar última planilha</span><button disabled={Boolean(downloading)} onClick={() => downloadLatest("teorico")}><Download />{downloading === "teorico" ? "Baixando..." : "Teórica"}</button><button disabled={Boolean(downloading)} onClick={() => downloadLatest("pratico")}><Download />{downloading === "pratico" ? "Baixando..." : "Prática"}</button></div></header>
    {error && <div className="alert error user-feedback">{error}</div>}
    <section className="update-grid"><div className="panel upload-card">
      <div className="step"><span>1</span><div><h3>Selecione a base</h3><p>Escolha qual conjunto deseja atualizar.</p></div></div>
      <div className="segmented"><button className={type === "teorico" ? "active" : ""} onClick={() => { setType("teorico"); setPreview(null); }}>Base teórica</button><button className={type === "pratico" ? "active" : ""} onClick={() => { setType("pratico"); setPreview(null); }}>Base prática</button></div>
      <div className="step"><span>2</span><div><h3>Envie a planilha</h3><p>Somente XLSX, com limite de 4,4 MB.</p></div></div>
      <label className="dropzone"><UploadCloud /><strong>{file ? file.name : "Arraste ou selecione a planilha"}</strong><span>O arquivo será validado antes da atualização</span><input type="file" accept=".xlsx" onChange={(event) => { setFile(event.target.files?.[0] || null); setPreview(null); }} /></label>
      <button className="primary" disabled={!file || busy} onClick={analyze}>{busy ? "Analisando..." : "Comparar com a base atual"}</button><div className="info"><Info />Nenhum dado é alterado durante esta etapa.</div>
    </div><div className="panel preview-card">
      <div className="step"><span>3</span><div><h3>Revise as diferenças</h3><p>Confirme somente depois de conferir o resumo.</p></div></div>
      {!preview ? <div className="preview-empty"><FileSpreadsheet /><strong>Aguardando comparação</strong><span>O resultado detalhado aparecerá aqui.</span></div> : <><div className="diff-grid"><div className="diff added"><Check /><strong>{preview.comparison.counts.added}</strong><span>Novos</span></div><div className="diff changed"><History /><strong>{preview.comparison.counts.changed}</strong><span>Alterados</span></div><div className="diff removed"><X /><strong>{preview.comparison.counts.removed}</strong><span>Removidos</span></div><div className="diff unchanged"><FileSpreadsheet /><strong>{preview.comparison.counts.unchanged}</strong><span>Sem alteração</span></div></div><div className="changes-list">{preview.comparison.changed.slice(0, 8).map((item) => <div key={item.key}><strong>{item.nome}</strong><span>{item.fields.map((field) => fieldLabels[field] ?? field).join(", ")}</span></div>)}{preview.comparison.changed.length > 8 && <small>+ {preview.comparison.changed.length - 8} alterações adicionais</small>}</div><button className="primary success" disabled={busy} onClick={confirm}>Confirmar e atualizar base</button></>}
    </div></section>
    <section className="panel table-panel"><div className="panel-title"><div><h3>Histórico de atualizações</h3><p>Registro auditável das últimas importações.</p></div></div><div className="table-scroll"><table><thead><tr><th>Data</th><th>Base</th><th>Arquivo</th><th>Responsável</th><th>Novos</th><th>Alterados</th><th>Removidos</th><th>Total</th><th>Status</th></tr></thead><tbody>{logs.map((item) => <tr key={item.id}><td>{updateDateFormatter.format(new Date(item.created_at))}</td><td>{item.dataset_type}</td><td>{item.filename}</td><td>{item.performed_by_name}</td><td className="positive">+{item.added_count}</td><td>{item.changed_count}</td><td className="negative">-{item.removed_count}</td><td>{item.total_count}</td><td><span className="status approved">Concluído</span></td></tr>)}</tbody></table></div></section>
  </div>;
}
