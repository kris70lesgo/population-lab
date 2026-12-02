export async function GET() {
  const base = process.env.COORDINATOR_URL;
  if (!base) {
    return Response.json({ status: "unavailable", detail: "Coordinator service binding is not configured." }, { status: 503 });
  }
  try {
    const upstream = await fetch(`${base.replace(/\/+$/, "")}/api/health`, { cache: "no-store" });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json", "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json({ status: "unavailable", detail: "Coordinator service could not be reached." }, { status: 502 });
  }
}
