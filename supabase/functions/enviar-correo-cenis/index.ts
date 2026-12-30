// supabase/functions/enviar-correo-cenis/index.ts
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function escapeHtml(str: unknown): string {
  return String(str ?? "")
    .replace(/&/g, "&")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/"/g, """);
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const defaultFrom = Deno.env.get("CENIS_FROM_EMAIL") || "CENIS Ismerely <notificaciones@tudominio.com>";

    if (!resendApiKey) {
      return new Response(
        JSON.stringify({ ok: false, error: "Falta configurar RESEND_API_KEY en Supabase Secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const destinatarios: string[] = Array.isArray(body.destinatarios)
      ? body.destinatarios.map((d) => String(d).trim()).filter(Boolean)
      : [];

    if (!destinatarios.length) {
      return new Response(
        JSON.stringify({ ok: false, error: "No se recibieron destinatarios válidos." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const asunto = String(body.asunto || "ISMERELY · Notificación CENIS");
    const nombre = String(body.nombre || "Equipo CENIS");
    const periodo = String(body.periodo || "");
    const tipoPlantilla = String(body.tipoPlantilla || "ejecutivo");
    const contenido = String(body.contenido || "");
    const replyTo = body.reply_to || body.from_email || undefined;

    const html = `
      <div style="font-family: Poppins, Arial, sans-serif; color: #2b1926; max-width: 680px; margin: 0 auto; border: 1px solid #f4dce8; border-radius: 12px; overflow: hidden;">
        <div style="background: #2b1926; color: #ffffff; padding: 16px 20px; border-bottom: 4px solid #8cc63f;">
          <h2 style="margin: 0; font-size: 18px;">ISMERELY · Sistema CENIS</h2>
          <p style="margin: 4px 0 0; font-size: 12px; color: #f49ac1;">${escapeHtml(asunto)}</p>
        </div>
        <div style="padding: 20px;">
          <p style="margin-top: 0; font-size: 13px;"><strong>Para:</strong> ${escapeHtml(nombre)}</p>
          ${periodo ? `<p style="font-size: 13px;"><strong>Referencia / Periodo:</strong> ${escapeHtml(periodo)}</p>` : ""}
          <p style="font-size: 12px; color: #7a5c70;"><strong>Tipo de envío:</strong> ${escapeHtml(tipoPlantilla)}</p>
          <pre style="background: #fff5fa; border: 1px solid #f4dce8; border-radius: 10px; padding: 14px; font-size: 12px; white-space: pre-wrap; line-height: 1.5;">${escapeHtml(contenido)}</pre>
        </div>
      </div>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: defaultFrom,
        to: destinatarios,
        reply_to: replyTo,
        subject: asunto,
        html,
        text: contenido,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      return new Response(
        JSON.stringify({ ok: false, error: data?.message || "Error al enviar con Resend", details: data }),
        { status: res.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ ok: true, id: data?.id || null, enviados: destinatarios.length }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : "Error inesperado" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});