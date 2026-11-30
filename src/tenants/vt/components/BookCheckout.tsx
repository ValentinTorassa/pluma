"use client";

import { type FormEvent, useState, useSyncExternalStore } from "react";
import { copy } from "../messages";
import { signupRefFor } from "../lib/session-ref";

const m = copy.book.buy;

export type CheckoutOption = {
  key: "ars" | "usd";
  provider: "mercadopago" | "paypal";
  label: string;
  price: string;
  providerName: string;
  /** Link fijo (pago manual) o null si el pago lo crea el sitio */
  url: string | null;
};

type Status = keyof typeof m.status;

/** `?compra=` de la URL (la vuelta del pago); null en el servidor y si no hay */
function readStatus(): Status | null {
  const s = new URLSearchParams(window.location.search).get("compra");
  return s && s in m.status ? (s as Status) : null;
}
const noSubscribe = () => () => {};

/**
 * Los botones de compra de /libro con envío automático: el mail del comprador
 * y un botón por opción. Las opciones automáticas piden el pago a
 * `/api/ebook/checkout` y llevan al proveedor; las manuales siguen siendo links.
 * Al volver del pago, `?compra=` muestra cómo quedó.
 */
export function BookCheckout({ options }: { options: CheckoutOption[] }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const status = useSyncExternalStore(noSubscribe, readStatus, () => null);
  const hasAuto = options.some((o) => o.url === null);

  async function pay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const provider = submitter?.value;
    if (!provider || busy) return;
    const form = e.currentTarget;
    if (!form.reportValidity()) return;
    setError(null);
    setBusy(provider);
    try {
      const ref = signupRefFor(window.location.search) ?? "";
      const res = await fetch("/api/ebook/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, email, ref }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (!res.ok || !data.url) throw new Error(data.message ?? m.failed);
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : m.failed);
      setBusy(null);
    }
  }

  return (
    <form className="bookbuy-form" onSubmit={pay}>
      {status && (
        <p className={status === "ok" || status === "pendiente" ? "bookbuy-status" : "bookbuy-status bookbuy-status-warn"} role="status">
          {m.status[status]}
        </p>
      )}
      {hasAuto && (
        <label className="bookbuy-email">
          <span>{m.emailLabel}</span>
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            inputMode="email"
            maxLength={254}
            placeholder={m.emailPlaceholder}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      )}
      <div className="bookbuy-opts">
        {options.map((o, i) => {
          const cls = i === 0 ? "bookbuy-opt bookbuy-opt-main" : "bookbuy-opt";
          const body = (
            <>
              <span className="bookbuy-label">{o.label}</span>
              <span className="bookbuy-price">{o.price}</span>
              <span className="bookbuy-provider">
                {busy === o.provider ? m.busy : o.providerName}
                {busy !== o.provider && <span aria-hidden="true">{" →"}</span>}
              </span>
            </>
          );
          return o.url ? (
            <a key={o.key} className={cls} href={o.url} rel="noopener noreferrer">
              {body}
            </a>
          ) : (
            <button key={o.key} className={cls} type="submit" name="provider" value={o.provider} disabled={busy !== null}>
              {body}
            </button>
          );
        })}
      </div>
      {error && (
        <p className="bookbuy-error" role="alert">
          {error}
        </p>
      )}
      <p className="bookbuy-note">{hasAuto ? m.noteAuto : m.note}</p>
    </form>
  );
}
