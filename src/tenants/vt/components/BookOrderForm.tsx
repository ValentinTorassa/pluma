"use client";

import { type RefObject, useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { config } from "../config";
import { EMAIL_LIMIT, NAME_LIMIT, type OrderState, rememberOrder, rememberedOrder } from "../lib/book-order";
import type { saveBookOrder } from "../lib/save-book-order";
import { links } from "../links";
import { copy } from "../messages";

const m = copy.book.buy;
type Option = { key: "ars" | "usd"; amount: number; price: string };
const providers = { ars: m.arsProvider, usd: m.usdProvider };

/*
 * El pago se hace en otro sitio y la página se pierde de vista. El código del
 * último pedido queda en este navegador para mostrarlo a la vuelta.
 */
const ORDER_KEY = `${config.storagePrefix}:book-order`;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
function savedOrder(): string | null {
  try {
    return rememberedOrder(localStorage.getItem(ORDER_KEY), Date.now());
  } catch {
    return null;
  }
}
function saveOrder(code: string) {
  try {
    localStorage.setItem(ORDER_KEY, rememberOrder(code, Date.now()));
  } catch {
    /* sin localStorage: el código queda solo en pantalla */
  }
  listeners.forEach((listener) => listener());
}

/**
 * Al salir a pagar, el código va en el portapapeles. Se copia en el mismo clic,
 * sin esperar: el navegador se va enseguida y `clipboard.writeText` no llega a
 * terminar. El enlace no se toca; si la copia falla, el pago sigue igual.
 */
function copyOnTheWay(shown: HTMLElement | null, code: string) {
  try {
    const selection = window.getSelection();
    if (shown && selection) {
      const range = document.createRange();
      range.selectNodeContents(shown);
      selection.removeAllRanges();
      selection.addRange(range);
      if (document.execCommand("copy")) return;
    }
  } catch {
    /* queda el intento de abajo */
  }
  void navigator.clipboard?.writeText(code).catch(() => {});
}

function Reference({ label: title, code, shown }: { label: string; code: string; shown?: RefObject<HTMLElement | null> }) {
  const [label, setLabel] = useState(m.copy);
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setLabel(m.copied);
    } catch {
      setLabel(m.copyManually);
    }
  }
  return (
    <div className="bookorder-code">
      <span>{title}</span>
      <strong ref={shown}>{code}</strong>
      <button type="button" className="textlink" aria-live="polite" onClick={copyCode}>{label}</button>
    </div>
  );
}

export function BookOrderForm({ options, saveAction }: { options: Option[]; saveAction: typeof saveBookOrder }) {
  const [state, action, pending] = useActionState<OrderState, FormData>(saveAction, null);
  const [fields, setFields] = useState({ name: "", email: "", payer: "" });
  const [editing, setEditing] = useState(false);
  const saved = useSyncExternalStore(subscribe, savedOrder, () => null);
  const shown = useRef<HTMLElement>(null);
  const code = state && "code" in state ? state.code : null;
  useEffect(() => {
    if (code) saveOrder(code);
  }, [code]);
  const contact = <a className="textlink" href={`${links.portfolio}#contact`}>{m.contact}</a>;
  if (!pending && !editing && state && "delivery" in state) {
    const order = state;
    const paypal = order.currency === "usd";
    return (
      <div className="bookorder" role="status">
        <h3>{m.review}</h3>
        <p>{m.check}</p>
        <dl>
          <dt>{m.name}</dt><dd>{order.delivery.name}</dd>
          <dt>{m.email}</dt><dd>{order.delivery.email}</dd>
          {order.delivery.payer && <><dt>{m.payer}</dt><dd>{order.delivery.payer}</dd></>}
        </dl>
        <button type="button" className="textlink" onClick={() => setEditing(true)}>{m.edit}</button>
        {paypal && <p>{m.referenceHint}</p>}
        <Reference label={m.reference} code={order.code} shown={shown} />
        <a className="bookorder-pay" href={order.url} rel="noopener noreferrer"
          onClick={paypal ? () => copyOnTheWay(shown.current, order.code) : undefined}>
          {m.pay(providers[order.currency])}<strong>{order.price} →</strong>
        </a>
        <p>{paypal ? m.unpasted : m.keepCode} {contact}</p>
      </div>
    );
  }
  const invalid = state && "error" in state ? state.error : null;
  return (
    <form className="bookorder" action={action} onSubmit={() => setEditing(false)}>
      {saved && !code && (
        <>
          <Reference label={m.savedOrder} code={saved} />
          <p>{m.savedHint} {contact}</p>
        </>
      )}
      <p>{m.delivery}</p>
      <div className="bookorder-fields">
        <label>
          {m.name}
          <input name="name" required maxLength={NAME_LIMIT} autoComplete="off" value={fields.name}
            aria-invalid={invalid === "invalidName"} onChange={(e) => setFields({ ...fields, name: e.target.value })} />
          <span>{m.nameHint}</span>
        </label>
        <label>
          {m.email}
          <input name="email" required type="email" maxLength={EMAIL_LIMIT} autoComplete="email" value={fields.email}
            aria-invalid={invalid === "invalidEmail"} onChange={(e) => setFields({ ...fields, email: e.target.value })} />
          <span>{m.emailHint}</span>
        </label>
      </div>
      <label>
        {m.payerOptional}
        <input name="payer" maxLength={NAME_LIMIT} autoComplete="off" value={fields.payer}
          aria-invalid={invalid === "invalidPayer"} onChange={(e) => setFields({ ...fields, payer: e.target.value })} />
        <span>{m.payerHint}</span>
      </label>
      {invalid && <p role="alert">{m[invalid]} {contact}</p>}
      {options.map(({ key, amount, price }) => (
        <div key={key}>
          <input type="hidden" name={key} value={amount} />
          <button type="submit" name="currency" value={key} className="bookorder-pay" disabled={pending}>
            {pending ? m.saving : m.save}
            <strong>{providers[key]} · {price} →</strong>
          </button>
        </div>
      ))}
    </form>
  );
}
