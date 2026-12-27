import { Order } from "./models";

const NEXT: Record<string, string> = {
  PLACED: "ACCEPTED",
  ACCEPTED: "PREPARING",
  PREPARING: "OUT_FOR_DELIVERY",
  OUT_FOR_DELIVERY: "DELIVERED",
};

/** Advances every order that has sat in its status for stepMs. */
export async function tick(stepMs: number, now = new Date()) {
  const due: any[] = await Order.find({
    status: { $in: Object.keys(NEXT) as any },
    updatedAt: { $lte: new Date(now.getTime() - stepMs) },
  });
  for (const o of due) {
    const status = NEXT[o.status];
    // Matching the old status avoids overwriting a concurrent cancel.
    await Order.updateOne(
      { _id: o._id, status: o.status },
      { status, $push: { history: { status, at: now } } },
    );
  }
}
