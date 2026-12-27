"use client";
import { useEffect, useRef, useState } from "react";
import { api, streamChat } from "./api";
import Profile from "./Profile";

type Item =
  | { kind: "you" | "genie" | "error"; text: string }
  | { kind: "tool"; id: string; name: string; input: unknown; output?: any }
  | { kind: "order"; order: any };

const STATUS: Record<string, string> = {
  PLACED: "Placed", ACCEPTED: "Accepted", PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "Out for delivery", DELIVERED: "Delivered", CANCELLED: "Cancelled",
};
/** The model sometimes quotes dish (D1234) or restaurant (R012) ids despite being told not to. */
const hideIds = (text: string) =>
  text.replace(/\s*\((?:(?:dish|restaurant)?\s*id:?\s*)?(?:D\d{4}|R\d{3})\)|\s*\b(?:D\d{4}|R\d{3})\b/gi, "");
const EMPTY = { items: [] as any[], total: 0 };
const EXAMPLES = [
  "Something spicy under ₹300",
  "A light, healthy lunch",
  "North Indian dinner for two",
  "Dinner that arrives in 30 minutes",
];

export default function Home() {
  const [user, setUser] = useState<any>(undefined);
  const [editing, setEditing] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [cart, setCart] = useState(EMPTY);
  const [preview, setPreview] = useState<any>(null);
  const [agreed, setAgreed] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const streams = useRef<EventSource[]>([]);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api("/me").then(setUser, () => setUser(null));
    return () => streams.current.forEach((s) => s.close());
  }, []);
  useEffect(() => {
    if (user) api("/cart").then(setCart, () => {});
  }, [user]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [items]);

  const add = (item: Item) => setItems((all) => [...all, item]);
  const showPreview = (p: any) => { setPreview(p); setAgreed(false); };

  function track(orderId: string) {
    const source = new EventSource(`/api/orders/${orderId}/stream`);
    streams.current.push(source);
    source.onmessage = (e) => {
      const order = JSON.parse(e.data);
      setItems((all) => {
        const i = all.findIndex((x) => x.kind === "order" && x.order.orderId === orderId);
        return i < 0 ? [...all, { kind: "order", order }] : all.map((x, j) => (j === i ? { kind: "order", order } : x));
      });
      if (["DELIVERED", "CANCELLED"].includes(order.status)) source.close();
    };
  }

  function onEvent(e: any) {
    if (e.type === "text") {
      setItems((all) => {
        const last = all[all.length - 1];
        return last?.kind === "genie"
          ? [...all.slice(0, -1), { kind: "genie", text: last.text + e.text }]
          : [...all, { kind: "genie", text: e.text }];
      });
    } else if (e.type === "tool") add({ kind: "tool", id: e.id, name: e.name, input: e.input });
    else if (e.type === "tool-result") setItems((all) => all.map((x) => (x.kind === "tool" && x.id === e.id ? { ...x, output: e.output } : x)));
    else if (e.type === "cart") setCart(e.cart);
    else if (e.type === "preview") showPreview(e.preview);
    else if (e.type === "error") add({ kind: "error", text: e.message });
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try { await work(); } catch (e: any) { setNotice(e.message); }
    setBusy(false);
  }

  const ask = (message: string) => {
    if (!message || busy) return;
    setInput("");
    add({ kind: "you", text: message });
    run(() => streamChat(message, onEvent));
  };
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    ask(input.trim());
  };

  const confirm = () => run(async () => {
    const order = await api("/genie/confirm", "POST", {
      confirmationId: preview.confirmationId, ...(preview.requiresHighValueAck && { acknowledgeHighValue: agreed }),
    });
    showPreview(null);
    setCart(EMPTY);
    track(order.orderId);
  });

  const setQuantity = (dishId: string, quantity: number) => run(async () => {
    showPreview(null);
    setCart(await api(`/cart/items/${dishId}`, "PATCH", { quantity }));
  });

  if (user === undefined) return <p className="loading">Loading…</p>;
  if (!user) return <Profile onDone={setUser} />;
  if (editing) return <Profile user={user} onBack={() => setEditing(false)} onDone={(u) => { setUser(u); setEditing(false); showPreview(null); }} />;

  return (
    <div className="shell">
      <header>
        <strong>Genie by Twiggy</strong>
        <button onClick={() => run(async () => { await api("/genie", "DELETE"); setItems([]); showPreview(null); })}>New chat</button>
        <button onClick={() => setEditing(true)}>Profile</button>
        <button onClick={() => run(async () => { await api("/auth/logout", "POST"); location.reload(); })}>Log out</button>
      </header>

      <main>
        <div className="log" aria-live="polite">
          {!items.length && (
            <div className="welcome">
              <h1>What are you craving?</h1>
              <p>Tell me in your own words, or start with one of these.</p>
              <div className="examples">
                {EXAMPLES.map((x) => <button key={x} disabled={busy} onClick={() => ask(x)}>{x}</button>)}
              </div>
            </div>
          )}
          {items.map((x, i) =>
            x.kind === "tool" ? (
              <details key={i} className={x.output?.error ? "tool failed" : "tool"}>
                <summary>{x.name.replaceAll("_", " ")}: {!x.output ? "running" : x.output.error ? x.output.error.message : "done"}</summary>
                <pre>{JSON.stringify({ input: x.input, output: x.output }, null, 2)}</pre>
              </details>
            ) : x.kind === "order" ? (
              <div key={i} className="order">
                <b>Order {x.order.orderId.slice(-6)}: {STATUS[x.order.status]}</b>
                <span>₹{x.order.total}</span>
                {["PLACED", "ACCEPTED"].includes(x.order.status) && (
                  <button onClick={() => run(() => api(`/orders/${x.order.orderId}/cancel`, "POST"))}>Cancel order</button>
                )}
              </div>
            ) : (
              <p key={i} className={x.kind}>{x.kind === "genie" ? hideIds(x.text) : x.text}</p>
            ),
          )}
          <div ref={end} />
        </div>
        <form className="composer" onSubmit={send}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="What would you like?" aria-label="Message Genie" maxLength={1000} />
          <button className="primary" disabled={busy}>Send</button>
        </form>
      </main>

      <aside className="ticket" aria-label="Cart">
        <h2>Your cart</h2>
        {!cart.items.length && <p className="hint">Nothing here yet.</p>}
        <ul>
          {cart.items.map((i) => (
            <li key={i.dishId}>
              <span>{i.name}</span>
              <span className="qty">
                <button disabled={busy} onClick={() => setQuantity(i.dishId, i.quantity - 1)} aria-label={`One less ${i.name}`}>−</button>
                {i.quantity}
                <button disabled={busy || i.quantity >= 50} onClick={() => setQuantity(i.dishId, i.quantity + 1)} aria-label={`One more ${i.name}`}>+</button>
              </span>
              <span>₹{i.price * i.quantity}</span>
            </li>
          ))}
        </ul>
        {!!cart.items.length && <p className="total"><span>Total</span><span>₹{cart.total}</span></p>}
        {preview && (
          <section className="preview">
            <h3>Ready to order</h3>
            <p>₹{preview.total} to {preview.deliveryAddress}, in about {preview.etaMinutes} minutes.</p>
            {preview.warnings.map((w: string) => <p key={w} className="error">{w}</p>)}
            {preview.requiresHighValueAck && (
              <label className="check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />Yes, I want to spend ₹{preview.total}</label>
            )}
            <button className="confirm" disabled={busy || (preview.requiresHighValueAck && !agreed)} onClick={confirm}>Confirm order</button>
          </section>
        )}
        {notice && <p className="error" role="alert">{notice}</p>}
      </aside>
    </div>
  );
}
