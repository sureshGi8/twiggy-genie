"use client";
import { useEffect, useState } from "react";
import { api } from "./api";

const words = (status: string) => status.replaceAll("_", " ").toLowerCase();

export default function PastOrders() {
  const [orders, setOrders] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api("/orders").then(setOrders, (e) => setError(e.message));
  }, []);

  return (
    <section className="past">
      <h2>Past orders</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {!orders && !error && <p className="hint">Loading…</p>}
      {orders?.length === 0 && <p className="hint">No orders yet. Your first one will show up here.</p>}
      <ul>
        {orders?.map((o) => (
          <li key={o.orderId}>
            {o.items.map((i: any) => <div key={i.dishId}><span>{i.quantity} × {i.name}</span></div>)}
            <div><b>₹{o.total}</b><small>{words(o.status)}</small></div>
            <small>{new Date(o.history[0].at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}
