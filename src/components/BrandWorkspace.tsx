"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  brandDomain,
  comparableHistory,
  type WorkspaceData,
  type WorkspaceOrder,
} from "@/lib/commerce/workspace";
import styles from "./BrandWorkspace.module.css";
type Billing = {
  status: string;
  checkoutStatus?: string;
  amount?: number;
  currency?: string;
  refunded?: boolean;
  receipt?: string;
  invoices: {
    id: string;
    number: string | null;
    status: string | null;
    amount: number;
    currency: string;
    date: number;
    url: string | null;
    pdf: string | null;
  }[];
  hasMoreInvoices?: boolean;
};
const categories = ["accessibility", "seo", "performance", "geo"];
const colors = ["#3557d6", "#147b64", "#a15c08", "#8546b5"];
export default function BrandWorkspace({
  language,
}: {
  language: "fr" | "en";
}) {
  const fr = language === "fr";
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [domain, setDomain] = useState("");
  const [tab, setTab] = useState("overview");
  const [page, setPage] = useState("");
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const [version, setVersion] = useState("");
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [billing, setBilling] = useState<Record<string, Billing>>({});
  const [loadingBill, setLoadingBill] = useState("");
  const text = (a: string, b: string) => (fr ? a : b);
  const date = (v: string | number) =>
    new Date(v).toLocaleDateString(language, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  const money = (amount: number, currency = "cad") =>
    new Intl.NumberFormat(language + "-CA", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(amount / 100);
  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/workspace", {
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw Error();
      setData(await r.json());
      setMessage("");
    } catch {
      setMessage(
        language === "fr"
          ? "Impossible de charger les données. Réessayez."
          : "Unable to load data. Please retry.",
      );
    }
  }, [language]);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      await refresh();
      if (!stopped) timer = setTimeout(() => void poll(), 120000);
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [refresh]);
  const domains = useMemo(
    () =>
      data
        ? Array.from(
            new Set([
              ...data.orders.map((o) => brandDomain(o.url)),
              ...data.sites.map((s) => brandDomain(s.url)),
              ...data.snapshots.map((s) => brandDomain(s.url)),
            ]),
          ).sort()
        : [],
    [data],
  );
  const current = domains.includes(domain) ? domain : (domains[0] ?? "");
  const orders =
    data?.orders.filter((o) => brandDomain(o.url) === current) ?? [];
  const snapshots =
    data?.snapshots.filter((s) => brandDomain(s.url) === current) ?? [];
  const pages = Array.from(new Set(snapshots.map((s) => s.url))).sort();
  const currentPage = pages.includes(page) ? page : (pages[0] ?? "");
  const versions = Array.from(
    new Set(
      snapshots
        .filter((s) => s.url === currentPage)
        .flatMap((s) => s.scores.map((r) => r.version)),
    ),
  ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const currentVersion = versions.includes(version)
    ? version
    : (versions.at(-1) ?? "");
  const history = comparableHistory(
    snapshots,
    currentPage,
    currentVersion,
    since,
  ).filter((s) => !until || s.date.slice(0, 10) <= until);
  const latest = history.at(-1);
  const pointX = (index: number) => {
    const first = Date.parse(history[0]?.date ?? "");
    const last = Date.parse(history.at(-1)?.date ?? "");
    return last > first
      ? 40 + ((Date.parse(history[index]!.date) - first) / (last - first)) * 740
      : 410;
  };
  const sites = data?.sites.filter((s) => brandDomain(s.url) === current) ?? [];
  const orderStatus = (s: string) =>
    ({
      pending: text("En attente de paiement", "Awaiting payment"),
      paid: text("Payé · préparation en attente", "Paid · awaiting generation"),
      processing: text("Génération en cours", "Generating"),
      running: text("Génération en cours", "Generating"),
      ready: text("PDF disponible", "PDF ready"),
      failed: text("Génération échouée", "Generation failed"),
      expired: text("Paiement expiré", "Payment expired"),
      refunded: text("Remboursé", "Refunded"),
    })[s] ?? text("Traitement en cours", "Processing");
  async function rename() {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: current, name }),
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw Error();
      await refresh();
      setName("");
    } catch {
      setMessage(
        text("Le nom n’a pas pu être enregistré.", "Could not save the name."),
      );
    } finally {
      setBusy(false);
    }
  }
  async function loadBilling(o: WorkspaceOrder) {
    setLoadingBill(o.id);
    setMessage("");
    try {
      const r = await fetch("/api/workspace/billing?order=" + o.id, {
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw Error();
      const value = await r.json();
      setBilling((b) => ({ ...b, [o.id]: value }));
    } catch {
      setMessage(
        text(
          "Stripe est temporairement indisponible. Réessayez.",
          "Stripe is temporarily unavailable. Please retry.",
        ),
      );
    } finally {
      setLoadingBill("");
    }
  }
  async function manageSubscription() {
    setBusy(true);
    try {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw Error();
      const value = await r.json();
      if (value.url) location.assign(value.url);
    } catch {
      setMessage(
        text(
          "Le portail Stripe est temporairement indisponible.",
          "The Stripe portal is temporarily unavailable.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function retry(id: string) {
    setBusy(true);
    try {
      const r = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw Error();
      await refresh();
    } catch {
      setMessage(
        text(
          "La relance a échoué. Réessayez plus tard.",
          "Retry failed. Please try again later.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={styles.workspace}
      aria-label={text("Espace marques", "Brand workspace")}
    >
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>
            SITE SCANNER / {text("ESPACE CLIENT", "CLIENT WORKSPACE")}
          </p>
          <h2>
            {text(
              "Vos marques, en un seul endroit",
              "Your brands, in one place",
            )}
          </h2>
          <p>
            {text(
              "Suivez vos pages, retrouvez vos rapports et gérez vos achats.",
              "Track your pages, find your reports and manage purchases.",
            )}
          </p>
        </div>
        <a href="#new-analysis" className={styles.primary}>
          {text("+ Nouvelle analyse", "+ New analysis")}
        </a>
      </header>
      {message && (
        <p role="status" className={styles.notice}>
          {message}{" "}
          <button onClick={() => void refresh()}>
            {text("Actualiser", "Refresh")}
          </button>
        </p>
      )}
      {!data ? (
        <p role="status">
          {text("Chargement de votre espace…", "Loading your workspace…")}
        </p>
      ) : !domains.length ? (
        <div className={styles.empty}>
          <h3>
            {text(
              "Votre première marque vous attend",
              "Your first brand starts here",
            )}
          </h3>
          <p>
            {text(
              "Après votre premier achat, vos analyses et documents seront regroupés ici par domaine.",
              "After your first purchase, analyses and documents will be grouped here by domain.",
            )}
          </p>
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <label>
              {text("Marque", "Brand")}
              <select
                value={current}
                onChange={(e) => {
                  setDomain(e.target.value);
                  setPage("");
                  setVersion("");
                }}
              >
                {domains.map((d) => (
                  <option key={d} value={d}>
                    {data.names[d] ?? d}
                  </option>
                ))}
              </select>
            </label>
            <span>{current}</span>
            <details>
              <summary>{text("Renommer la marque", "Rename brand")}</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void rename();
                }}
              >
                <input
                  aria-label={text("Nom de la marque", "Brand name")}
                  maxLength={80}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <button disabled={busy}>{text("Enregistrer", "Save")}</button>
              </form>
            </details>
          </div>
          <nav
            className={styles.tabs}
            aria-label={text("Rubriques de la marque", "Brand sections")}
          >
            {[
              ["overview", text("Vue d’ensemble", "Overview")],
              ["pages", text("Pages et scores", "Pages & scores")],
              ["reports", text("Rapports PDF", "PDF reports")],
              ["billing", text("Achats et factures", "Purchases & invoices")],
              ["monitoring", text("Suivi", "Monitoring")],
            ].map(([id, label]) => (
              <button
                key={id}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id!)}
              >
                {label}
              </button>
            ))}
          </nav>
          {data.truncated && (
            <p className={styles.notice}>
              {text(
                "Affichage des 500 achats et 2 500 résultats les plus récents.",
                "Showing the most recent 500 purchases and 2,500 page results.",
              )}
            </p>
          )}
          {(tab === "overview" || tab === "pages") && (
            <>
              <div className={styles.stats}>
                <article>
                  <span>{text("Pages répertoriées", "Pages recorded")}</span>
                  <strong>{pages.length}</strong>
                  <small>
                    {text(
                      "dans l’historique disponible",
                      "in available history",
                    )}
                  </small>
                </article>
                <article>
                  <span>
                    {text("Rapports disponibles", "Available reports")}
                  </span>
                  <strong>
                    {
                      orders.filter(
                        (o) => o.kind === "pdf" && o.status === "ready",
                      ).length
                    }
                  </strong>
                  <small>PDF</small>
                </article>
                <article>
                  <span>{text("Suivi hebdomadaire", "Weekly monitoring")}</span>
                  <strong>
                    {sites.length &&
                    ["active", "trialing"].includes(data.subscription)
                      ? text("Actif", "Active")
                      : text("Inactif", "Inactive")}
                  </strong>
                  <small>
                    {text(
                      "Le statut détaillé est dans Suivi",
                      "Details in Monitoring",
                    )}
                  </small>
                </article>
              </div>
              <div className={styles.panel}>
                <h3>{text("L’évolution d’une page", "A page’s progress")}</h3>
                <p>
                  {text(
                    "Comparez la même page et la même méthode de calcul. Chaque courbe représente une catégorie d’analyse.",
                    "Compare the same page and scoring methodology. Each line represents an analysis category.",
                  )}
                </p>
                <div className={styles.filters}>
                  <label>
                    {text("Page", "Page")}
                    <select
                      value={currentPage}
                      onChange={(e) => {
                        setPage(e.target.value);
                        setVersion("");
                      }}
                    >
                      {pages.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {text("Méthode", "Method")}
                    <select
                      value={currentVersion}
                      onChange={(e) => setVersion(e.target.value)}
                    >
                      {versions.map((v) => (
                        <option key={v} value={v}>
                          {v === "legacy"
                            ? text("Ancienne méthode", "Legacy method")
                            : "v" + v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {text("Du", "From")}
                    <input
                      type="date"
                      value={since}
                      onChange={(e) => setSince(e.target.value)}
                    />
                  </label>
                  <label>
                    {text("Au", "To")}
                    <input
                      type="date"
                      value={until}
                      min={since}
                      onChange={(e) => setUntil(e.target.value)}
                    />
                  </label>
                </div>
                {!history.length ? (
                  <p className={styles.empty}>
                    {text(
                      "Aucun résultat pour cette sélection. Les achats non finalisés ne produisent aucun score.",
                      "No results for this selection. Uncompleted purchases have no scores.",
                    )}
                  </p>
                ) : (
                  <>
                    <div className={styles.scores}>
                      {categories.map((c, i) => {
                        const r = latest?.scores.find((r) => r.category === c);
                        return (
                          <article
                            key={c}
                            style={{ borderTopColor: colors[i] }}
                          >
                            <span>
                              {c === "accessibility"
                                ? text("Accessibilité", "Accessibility")
                                : c === "performance"
                                  ? "Performance"
                                  : c.toUpperCase()}
                            </span>
                            <strong>
                              {r?.score ?? "—"}
                              <small>/100</small>
                            </strong>
                            <small>
                              {r
                                ? `${r.findings} ${text("constats", "findings")}`
                                : text("Non mesuré", "Not measured")}
                            </small>
                          </article>
                        );
                      })}
                    </div>
                    {history.length < 2 ? (
                      <p className={styles.notice}>
                        {text(
                          "Un premier point de référence est disponible. Une prochaine analyse de cette page permettra de mesurer son évolution.",
                          "Your first baseline is ready. Another analysis of this page will show progress.",
                        )}
                      </p>
                    ) : (
                      <figure className={styles.chart}>
                        <svg
                          viewBox="0 0 800 240"
                          role="img"
                          aria-label={text(
                            "Évolution des scores sur 100. Données détaillées dans le tableau ci-dessous.",
                            "Scores over time out of 100. Detailed values in the table below.",
                          )}
                        >
                          {[0, 25, 50, 75, 100].map((n) => (
                            <g key={n}>
                              <line
                                x1="40"
                                x2="780"
                                y1={210 - n * 1.8}
                                y2={210 - n * 1.8}
                                stroke="#dce3ed"
                              />
                              <text
                                x="5"
                                y={215 - n * 1.8}
                                fill="#5b677b"
                                fontSize="12"
                              >
                                {n}
                              </text>
                            </g>
                          ))}
                          {categories.map((c, i) => (
                            <g key={c}>
                              {history.map((s, j) => {
                                const r = s.scores.find(
                                  (r) => r.category === c,
                                );
                                const previous = history[j - 1]?.scores.find(
                                  (r) => r.category === c,
                                );
                                const x = pointX(j);
                                return r ? (
                                  <g key={s.id}>
                                    {previous && (
                                      <line
                                        x1={pointX(j - 1)}
                                        y1={210 - previous.score * 1.8}
                                        x2={x}
                                        y2={210 - r.score * 1.8}
                                        stroke={colors[i]}
                                        strokeWidth="2"
                                      />
                                    )}
                                    <circle
                                      cx={x}
                                      cy={210 - r.score * 1.8}
                                      r="4"
                                      fill={colors[i]}
                                    >
                                      <title>
                                        {date(s.date)} · {c}: {r.score}/100
                                      </title>
                                    </circle>
                                  </g>
                                ) : null;
                              })}
                            </g>
                          ))}
                        </svg>
                        <figcaption>
                          {date(history[0]!.date)} → {date(latest!.date)}
                        </figcaption>
                      </figure>
                    )}
                    <details>
                      <summary>
                        {text(
                          "Voir les valeurs et les dates",
                          "View values and dates",
                        )}
                      </summary>
                      <div className={styles.tableWrap}>
                        <table>
                          <thead>
                            <tr>
                              <th>Date</th>
                              {categories.map((c) => (
                                <th key={c}>
                                  {c === "accessibility"
                                    ? text("Accessibilité", "Accessibility")
                                    : c.toUpperCase()}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {history.map((s) => (
                              <tr key={s.id}>
                                <td>
                                  {new Date(s.date).toLocaleString(language)}
                                </td>
                                {categories.map((c) => (
                                  <td key={c}>
                                    {s.scores.find((r) => r.category === c)
                                      ?.score ?? "—"}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  </>
                )}
              </div>
              {tab === "pages" && (
                <div className={styles.panel}>
                  <h3>
                    {text(
                      "Toutes les pages de cette marque",
                      "All pages for this brand",
                    )}
                  </h3>
                  <div className={styles.tableWrap}>
                    <table>
                      <thead>
                        <tr>
                          <th>URL</th>
                          <th>{text("Dernière analyse", "Latest analysis")}</th>
                          {categories.map((c) => (
                            <th key={c}>
                              {c === "accessibility"
                                ? text("Accessibilité", "Accessibility")
                                : c.toUpperCase()}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {pages.map((p) => {
                          const s = snapshots
                            .filter((s) => s.url === p)
                            .sort((a, b) => b.date.localeCompare(a.date))[0]!;
                          return (
                            <tr key={p}>
                              <td>
                                <button
                                  className={styles.pageLink}
                                  onClick={() => {
                                    setPage(p);
                                    setVersion("");
                                  }}
                                >
                                  {p}
                                </button>
                              </td>
                              <td>
                                {date(s.date)}
                                {s.error && (
                                  <p>
                                    {text(
                                      "Page inaccessible · aucun score",
                                      "Page unavailable · no score",
                                    )}
                                  </p>
                                )}
                              </td>
                              {categories.map((c) => (
                                <td key={c}>
                                  {s.scores.find((r) => r.category === c)
                                    ?.score ?? "—"}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
          {tab === "reports" && (
            <div className={styles.panel}>
              <h3>{text("Vos rapports PDF", "Your PDF reports")}</h3>
              <p>
                {text(
                  "Une ligne par achat. Le statut de génération est indépendant du paiement.",
                  "One entry per purchase. Generation status is separate from payment status.",
                )}
              </p>
              {!orders.some((o) => o.kind === "pdf") && (
                <p className={styles.empty}>
                  {text(
                    "Aucun rapport PDF pour cette marque.",
                    "No PDF reports for this brand.",
                  )}
                </p>
              )}
              {orders
                .filter((o) => o.kind === "pdf")
                .map((o) => (
                  <article className={styles.row} key={o.id}>
                    <div>
                      <strong>{o.url}</strong>
                      <p>
                        {date(o.created_at)} · {orderStatus(o.status)}
                      </p>
                    </div>
                    {o.status === "ready" && (
                      <a
                        className={styles.primary}
                        href={"/api/pdf?id=" + o.id}
                      >
                        {text("Télécharger le PDF", "Download PDF")}
                      </a>
                    )}
                    {["paid", "failed"].includes(o.status) && (
                      <button disabled={busy} onClick={() => void retry(o.id)}>
                        {text("Relancer sans payer", "Retry without paying")}
                      </button>
                    )}
                  </article>
                ))}
            </div>
          )}
          {tab === "billing" && (
            <div className={styles.panel}>
              <h3>
                {text(
                  "Achats, paiements et documents",
                  "Purchases, payments & documents",
                )}
              </h3>
              <p>
                {text(
                  "Consultez Stripe pour confirmer un paiement et récupérer les factures ou reçus disponibles. Aucun nouveau débit.",
                  "Check Stripe to confirm a payment and retrieve available invoices or receipts. No new charge.",
                )}
              </p>
              {sites.length > 0 && (
                <button
                  disabled={busy}
                  onClick={() => void manageSubscription()}
                >
                  {text(
                    "Gérer l’abonnement et toutes les factures dans Stripe",
                    "Manage subscription and all invoices in Stripe",
                  )}{" "}
                  ↗
                </button>
              )}
              {orders.map((o) => {
                const b = billing[o.id];
                return (
                  <article className={styles.purchase} key={o.id}>
                    <div className={styles.row}>
                      <div>
                        <strong>
                          {o.kind === "pdf"
                            ? text("Rapport PDF", "PDF report")
                            : text("Abonnement Site", "Site subscription")}
                        </strong>
                        <p>{o.url}</p>
                        <small>
                          {date(o.created_at)} ·{" "}
                          {o.kind === "site" &&
                          ["paid", "ready", "processing", "running"].includes(
                            o.status,
                          )
                            ? text(
                                "Offre Site · détails dans Suivi",
                                "Site plan · see Monitoring",
                              )
                            : orderStatus(o.status)}
                        </small>
                      </div>
                      <button
                        disabled={!!loadingBill}
                        onClick={() => void loadBilling(o)}
                      >
                        {loadingBill === o.id
                          ? text("Vérification…", "Checking…")
                          : text(
                              "Paiement et documents",
                              "Payment & documents",
                            )}
                      </button>
                    </div>
                    {b && (
                      <div className={styles.billingDetails}>
                        <p>
                          <strong>
                            {b.refunded
                              ? text("Remboursé", "Refunded")
                              : b.status === "paid"
                                ? text("Payé", "Paid")
                                : b.status === "no_payment_required"
                                  ? text(
                                      "Aucun paiement requis",
                                      "No payment required",
                                    )
                                  : b.checkoutStatus === "expired"
                                    ? text("Expiré", "Expired")
                                    : text("Non payé", "Unpaid")}
                          </strong>
                          {b.amount != null &&
                            " · " + money(b.amount, b.currency)}
                        </p>
                        {b.receipt && (
                          <a href={b.receipt} target="_blank" rel="noreferrer">
                            {text(
                              "Ouvrir le reçu Stripe",
                              "Open Stripe receipt",
                            )}{" "}
                            ↗
                          </a>
                        )}
                        {b.invoices.map((i) => (
                          <p key={i.id}>
                            {date(i.date * 1000)} ·{" "}
                            {i.number ?? text("Facture", "Invoice")} ·{" "}
                            {money(i.amount, i.currency)} ·{" "}
                            {i.status === "paid"
                              ? text("Payée", "Paid")
                              : i.status}{" "}
                            {i.url && (
                              <a href={i.url} target="_blank" rel="noreferrer">
                                {text("Consulter", "View")} ↗
                              </a>
                            )}{" "}
                            {i.pdf && (
                              <a href={i.pdf} target="_blank" rel="noreferrer">
                                PDF ↗
                              </a>
                            )}
                          </p>
                        ))}
                        {!b.invoices.length && !b.receipt && (
                          <p>
                            {text(
                              "Aucun document disponible dans Stripe pour cet achat.",
                              "No Stripe document available for this purchase.",
                            )}
                          </p>
                        )}
                        {b.hasMoreInvoices && (
                          <p>
                            {text(
                              "24 dernières factures affichées. L’historique complet est dans le portail Stripe.",
                              "Showing the latest 24 invoices. Full history is in the Stripe portal.",
                            )}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          {tab === "monitoring" && (
            <div className={styles.panel}>
              <h3>
                {text(
                  "Suivi hebdomadaire et alertes",
                  "Weekly monitoring & alerts",
                )}
              </h3>
              {sites.length ? (
                sites.map((s) => (
                  <article key={s.id}>
                    <strong>{s.url}</strong>
                    <p>
                      {text("Abonnement", "Subscription")} :{" "}
                      {["active", "trialing"].includes(data.subscription)
                        ? text("Actif", "Active")
                        : text(
                            "Inactif ou paiement à vérifier",
                            "Inactive or payment needs review",
                          )}
                    </p>
                    <p>
                      {text(
                        "Prochaine échéance programmée",
                        "Next scheduled run",
                      )}{" "}
                      : {date(s.next_run)}
                    </p>
                    <p>
                      {text(
                        "Les analyses sont exécutées uniquement si l’abonnement est actif. Les courriels signalent les nouveaux constats et les baisses de score.",
                        "Analyses run only with an active subscription. Emails highlight new findings and score regressions.",
                      )}
                    </p>
                  </article>
                ))
              ) : (
                <p>
                  {text(
                    "Aucun suivi pour cette marque. L’offre Site active les analyses hebdomadaires de jusqu’à 25 pages liées.",
                    "No monitoring for this brand. The Site plan enables weekly analyses of up to 25 linked pages.",
                  )}
                </p>
              )}
              <p className={styles.notice}>
                {text(
                  "L’offre actuelle permet un seul site suivi par compte. Les autres marques peuvent avoir leurs propres achats PDF.",
                  "The current plan supports one monitored site per account. Other brands can have their own PDF purchases.",
                )}
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
