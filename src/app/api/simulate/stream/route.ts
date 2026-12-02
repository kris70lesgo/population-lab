export const maxDuration = 300;

export async function POST(request: Request) {
  const base = process.env.COORDINATOR_URL;
  if (!base) {
    return Response.json({ detail: "Coordinator service binding is not configured." }, { status: 503 });
  }
  try {
    const upstream = await fetch(`${base.replace(/\/+$/, "")}/api/simulate/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: await request.text(),
      cache: "no-store",
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch {
    return Response.json({ detail: "Coordinator service could not be reached." }, { status: 502 });
  }
}
