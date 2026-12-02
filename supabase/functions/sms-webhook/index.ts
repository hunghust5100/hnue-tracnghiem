// Supabase Edge Function: sms-webhook
// Receives ViettelPay SMS balance notifications forwarded from MacroDroid (Android)
// Validates X-Api-Key, parses "+<amount> VND" and "NAP<id>", deduplicates via SHA-256,
// and atomically credits user points through public.process_viettel_sms_deposit RPC.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, x-api-key, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function parseViettelPaySms(rawMessage: string): {
  parsedAmount: number | null;
  parsedOrderCode: string;
} {
  const msg = String(rawMessage || '').trim();
  if (!msg) return { parsedAmount: null, parsedOrderCode: '' };

  // Match incoming positive transaction amount first, e.g. "GD +6.136.200 VND" or "+50,000d"
  // Intentionally ignores outgoing negative amounts like "GD -6.000.000 VND"
  const amtWithUnit = msg.match(/(?:GD[:\s]*)?\+\s*([0-9][0-9.,]*)\s*(?:VND|VNĐ|Đ|D\b)/i);
  const amtFallback = amtWithUnit || msg.match(/\+\s*([0-9][0-9.,]*)/);

  let parsedAmount: number | null = null;
  if (amtFallback && amtFallback[1]) {
    const cleanNum = amtFallback[1].replace(/[.,]/g, '');
    const n = Number.parseInt(cleanNum, 10);
    if (Number.isFinite(n) && n > 0) {
      parsedAmount = n;
    }
  }

  // Prefer parsing order code after "ND:" memo section, then fallback to whole message
  const ndPartMatch = msg.match(/\bND\s*:\s*([\s\S]*)$/i);
  const searchRegion = ndPartMatch ? ndPartMatch[1] : msg;
  const codeMatch = searchRegion.match(/\bNAP\s*(\d+)\b/i) || searchRegion.match(/NAP\s*(\d+)/i) || msg.match(/\bNAP\s*(\d+)\b/i);
  const parsedOrderCode = codeMatch ? `NAP${codeMatch[1]}` : '';

  return { parsedAmount, parsedOrderCode };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const expectedApiKey = (Deno.env.get('SMS_WEBHOOK_API_KEY') || '').trim();
  const providedApiKey = (req.headers.get('x-api-key') || '').trim();

  if (!expectedApiKey || !providedApiKey || providedApiKey !== expectedApiKey) {
    return jsonResponse({ error: 'Invalid API Key' }, 401);
  }

  let payload: { sender?: unknown; message?: unknown; receivedAt?: unknown } = {};
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const sender = String(payload.sender ?? '').trim();
  const rawMessage = String(payload.message ?? '').trim();
  const receivedAt = String(payload.receivedAt ?? '').trim();

  if (!rawMessage) {
    return jsonResponse({ status: 'ignored_empty', note: 'Empty SMS message' }, 200);
  }

  const { parsedAmount, parsedOrderCode } = parseViettelPaySms(rawMessage);
  const smsHash = await sha256Hex(`${sender}|${rawMessage}|${receivedAt}`);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Missing Supabase server credentials' }, 500);
  }

  const sbAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await sbAdmin.rpc('process_viettel_sms_deposit', {
    p_sms_hash: smsHash,
    p_sender: sender,
    p_raw_message: rawMessage,
    p_received_at: receivedAt,
    p_parsed_amount: parsedAmount,
    p_parsed_order_code: parsedOrderCode,
  });

  if (error) {
    console.error('process_viettel_sms_deposit error:', error);
    return jsonResponse({ error: error.message }, 500);
  }

  return jsonResponse({
    ...(data || { status: 'processed' }),
    parsed_amount: parsedAmount,
    parsed_order_code: parsedOrderCode,
  }, 200);
});
