import Stripe from "stripe";
import { requireUser } from "@/lib/commerce/auth";
import { sql, limit } from "@/lib/commerce/store";
import { stripe } from "@/lib/commerce/billing";
import { failure, privateHeaders } from "@/lib/commerce/http";
export async function GET(request: Request) {
  try {
    const u = await requireUser();
    const id = new URL(request.url).searchParams.get("order");
    if (!id || !/^[a-f0-9-]{36}$/.test(id)) throw new Error("invalid_input");
    const rows =
      await sql()`SELECT stripe_session FROM scanner_orders WHERE id=${id} AND user_id=${u.id}`;
    if (!rows[0]) throw new Error("not_found");
    if (!rows[0].stripe_session)
      return Response.json(
        { status: "not_started", invoices: [] },
        { headers: privateHeaders },
      );
    await limit("workspace-billing:" + u.id, 60);
    const api = stripe();
    const session = await api.checkout.sessions.retrieve(
      rows[0].stripe_session,
      { expand: ["payment_intent.latest_charge", "invoice"] },
      { timeout: 10000, maxNetworkRetries: 0 },
    );
    if (session.metadata?.userId !== u.id || session.metadata?.orderId !== id)
      throw new Error("forbidden");
    const intent = session.payment_intent as Stripe.PaymentIntent | null;
    const charge =
      intent && typeof intent !== "string"
        ? (intent.latest_charge as Stripe.Charge | null)
        : null;
    const invoice =
      session.invoice && typeof session.invoice !== "string"
        ? session.invoice
        : null;
    const subscription =
      typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id;
    const invoices = subscription
      ? (
          await api.invoices.list(
            { subscription, limit: 24 },
            { timeout: 10000, maxNetworkRetries: 0 },
          )
        ).data
      : invoice
        ? [invoice]
        : [];
    return Response.json(
      {
        status: session.payment_status,
        checkoutStatus: session.status,
        amount: session.amount_total,
        currency: session.currency,
        refunded: !!charge?.refunded,
        receipt: charge?.receipt_url ?? null,
        invoices: invoices.map((i) => ({
          id: i.id,
          number: i.number,
          status: i.status,
          amount: i.total,
          currency: i.currency,
          date: i.created,
          url: i.hosted_invoice_url,
          pdf: i.invoice_pdf,
        })),
        hasMoreInvoices: invoices.length === 24,
      },
      { headers: privateHeaders },
    );
  } catch (e) {
    return failure(e);
  }
}
