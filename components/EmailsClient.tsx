"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";

const TOKEN_KEY = "vireon_admin_token";

type Stats = {
  funnel: { leads: number; quizCompleted: number; checkout: number; purchased: number };
  sales: Record<string, { count: number; revenue: number }>;
  emails: Record<string, Record<string, number>>;
  recovered: { kind: string; sales: number; revenue: number }[];
  suppressed: Record<string, number>;
  errors: { kind: string; step: number; error: string; created_at: string }[];
  resendConfigured: boolean;
};

const KIND_LABEL: Record<string, string> = {
  access: "Acesso pós-compra",
  quiz_abandon: "Abandono de quiz",
  checkout_abandon: "Abandono de checkout",
  card_declined: "Cartão recusado",
};

function Kpi({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="app-card p-4">
      <p className="text-xs text-mist">{label}</p>
      <p className="mt-1 font-display text-2xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
    </div>
  );
}

const usd = (v: number) => `$${v.toFixed(2)}`;

export function EmailsClient() {
  const [token, setToken] = useState("");
  const [draft, setDraft] = useState("");
  const [days, setDays] = useState(7);
  const [data, setData] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      setToken(sessionStorage.getItem(TOKEN_KEY) || "");
    } catch {
      /* private mode */
    }
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/emails?days=${days}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        setToken("");
        setError("Token inválido.");
        return;
      }
      setData(await res.json());
    } catch {
      setError("Falha ao carregar.");
    } finally {
      setLoading(false);
    }
  }, [token, days]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!token) {
    return (
      <AdminShell>
        <form
          className="app-card max-w-md space-y-3 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            sessionStorage.setItem(TOKEN_KEY, draft.trim());
            setToken(draft.trim());
          }}
        >
          <h1 className="font-display text-2xl">E-mails</h1>
          <p className="text-sm text-mist">Cole o ADMIN_TOKEN configurado no Render.</p>
          <input className="app-input" type="password" value={draft} onChange={(e) => setDraft(e.target.value)} />
          {error && <p className="text-sm text-warn">{error}</p>}
          <button className="app-btn" type="submit">
            Entrar
          </button>
        </form>
      </AdminShell>
    );
  }

  const approved = data?.sales.approved;

  return (
    <AdminShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl">E-mails</h1>
          <select
            className="app-input ml-auto w-auto"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            aria-label="Período"
          >
            {[1, 7, 14, 30, 90].map((d) => (
              <option key={d} value={d}>
                Últimos {d} dias
              </option>
            ))}
          </select>
          <button type="button" className="app-btn w-auto" onClick={() => void load()} disabled={loading}>
            {loading ? "Carregando…" : "Atualizar"}
          </button>
        </div>

        {error && <p className="text-sm text-warn">{error}</p>}
        {data && !data.resendConfigured && (
          <p className="app-card p-4 text-sm text-warn">RESEND_API_KEY não configurada — a fila acumula, mas nenhum e-mail sai.</p>
        )}

        {data && (
          <>
            <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Kpi label="Leads (nome + e-mail)" value={data.funnel.leads} />
              <Kpi label="Quiz concluído" value={data.funnel.quizCompleted} />
              <Kpi label="Clicou no checkout" value={data.funnel.checkout} />
              <Kpi label="Compraram" value={data.funnel.purchased} />
              <Kpi
                label="Vendas aprovadas"
                value={approved?.count || 0}
                hint={`${usd(approved?.revenue || 0)} · ${data.sales.declined?.count || 0} recusadas · ${data.sales.refunded?.count || 0} reembolsos`}
              />
            </section>

            <section className="app-card overflow-x-auto p-5">
              <h2 className="mb-3 font-display text-lg">Esteiras</h2>
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-mist">
                  <tr>
                    <th className="py-1.5">Esteira</th>
                    <th>Enviados</th>
                    <th>Na fila</th>
                    <th>Cancelados</th>
                    <th>Falhas</th>
                    <th>Cliques</th>
                    <th>Vendas recuperadas</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(KIND_LABEL).map((kind) => {
                    const row = data.emails[kind] || {};
                    const rec = data.recovered.find((r) => r.kind === kind);
                    return (
                      <tr key={kind} className="border-t border-white/5">
                        <td className="py-2">{KIND_LABEL[kind]}</td>
                        <td>{row.sent || 0}</td>
                        <td>{(row.pending || 0) + (row.sending || 0)}</td>
                        <td>{row.cancelled || 0}</td>
                        <td>{row.failed || 0}</td>
                        <td>{kind === "access" ? "—" : row.clicks || 0}</td>
                        <td>{kind === "access" ? "—" : rec ? `${rec.sales} · ${usd(rec.revenue)}` : 0}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-faint">
                Descadastros: {data.suppressed.unsubscribe || 0} · Bounces: {data.suppressed.bounce || 0} · Reclamações de
                spam: {data.suppressed.complaint || 0}
              </p>
              {data.errors.length > 0 && (
                <div className="mt-3 text-xs text-warn">
                  {data.errors.map((e, i) => (
                    <p key={i}>
                      {KIND_LABEL[e.kind] || e.kind} #{e.step + 1}: {e.error}
                    </p>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AdminShell>
  );
}
