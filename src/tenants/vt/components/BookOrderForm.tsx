"use client";

import { useActionState, useState } from "react";
import { EMAIL_LIMIT, NAME_LIMIT, type OrderState } from "../lib/book-order";
import type { saveBookOrder } from "../lib/save-book-order";
import { links } from "../links";
import { copy } from "../messages";

const m = copy.book.buy;
type Option = { key: "ars" | "usd"; amount: number; price: string };
const providers = { ars: m.arsProvider, usd: m.usdProvider };

function Reference({ code }: { code: string }) {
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
      <span>{m.reference}</span>
      <strong>{code}</strong>
      <button type="button" className="textlink" aria-live="polite" onClick={copyCode}>{label}</button>
    </div>
  );
}

export function BookOrderForm({ options, saveAction }: { options: Option[]; saveAction: typeof saveBookOrder }) {
  const [state, action, pending] = useActionState<OrderState, FormData>(saveAction, null);
  const [fields, setFields] = useState({ name: "", email: "", payer: "" });
  const [editing, setEditing] = useState(false);
  const contact = <a className="textlink" href={`${links.portfolio}#contact`}>{m.contact}</a>;
  if (!pending && !editing && state && "delivery" in state) {
    return (
      <div className="bookorder" role="status">
        <h3>{m.review}</h3>
        <p>{m.check}</p>
        <dl>
          <dt>{m.name}</dt><dd>{state.delivery.name}</dd>
          <dt>{m.email}</dt><dd>{state.delivery.email}</dd>
          {state.delivery.payer && <><dt>{m.payer}</dt><dd>{state.delivery.payer}</dd></>}
        </dl>
        <button type="button" className="textlink" onClick={() => setEditing(true)}>{m.edit}</button>
        <Reference code={state.code} />
        {state.currency === "usd" && <p>{m.referenceHint}</p>}
        <a className="bookorder-pay" href={state.url} rel="noopener noreferrer">
          {m.pay(providers[state.currency])}<strong>{state.price} →</strong>
        </a>
        <p>{m.keepCode} {contact}</p>
      </div>
    );
  }
  const invalid = state && "error" in state ? state.error : null;
  return (
    <form className="bookorder" action={action} onSubmit={() => setEditing(false)}>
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
