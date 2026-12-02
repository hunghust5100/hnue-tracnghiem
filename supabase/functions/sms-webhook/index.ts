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

function extractPayloadFromRaw(rawBody: string, contentType: string): {
  sender: string;
  message: string;
  receivedAt: string;
} {
  const trimmed = rawBody.trim();
  if (!trimmed) return { sender: '', message: '', receivedAt: '' };

  // 1. Try standard JSON (also handle raw newlines injected inside SMS templates)
  if (trimmed.startsWith('{') || contentType.includes('application/json')) {
    const candidates = [trimmed, trimmed.replace(/\r?\n/g, ' ')];
    for (const candidate of candidates) {
      try {
        const obj = JSON.parse(candidate);
        if (obj && typeof obj === 'object') {
          const sender = String(obj.sender ?? obj.from ?? obj.phone ?? obj.pni ?? '').trim();
          const message = String(obj.message ?? obj.msg ?? obj.text ?? obj.content ?? obj.body ?? '').trim();
          const receivedAt = String(obj.receivedAt ?? obj.received_at ?? obj.time ?? obj.timestamp ?? obj.rt ?? '').trim();
          return { sender, message, receivedAt };
        }
      } catch {
        // try next candidate
      }
    }
  }

  // 2. Try x-www-form-urlencoded (e.g. sender=...&message=...)
  if (contentType.includes('application/x-www-form-urlencoded') || (!trimmed.startsWith('{') && /(?:^|&)(message|msg|text|body)=/i.test(trimmed))) {
    const params = new URLSearchParams(trimmed);
    const msgParam = params.get('message') ?? params.get('msg') ?? params.get('text') ?? params.get('body') ?? '';
    if (msgParam) {
      return {
        sender: (params.get('sender') ?? params.get('from') ?? params.get('pni') ?? '').trim(),
        message: msgParam.trim(),
        receivedAt: (params.get('receivedAt') ?? params.get('time') ?? params.get('rt') ?? '').trim(),
      };
    }
  }

  // 3. Fallback: plain-text SMS Forwarder template (e.g. "From : VIETTELPAY(...)\nTime : ...\nTK ViettelPay ...")
  const lines = trimmed.split(/\r?\n/);
  let sender = '';
  let receivedAt = '';
  const bodyLines: string[] = [];
  for (const line of lines) {
    const fromM = line.match(/^From\s*:\s*(.+)$/i);
    const timeM = line.match(/^(?:Time|Received|Date)\s*:\s*(.+)$/i);
    if (fromM && !sender && bodyLines.length === 0) {
      sender = fromM[1].trim();
    } else if (timeM && !receivedAt && bodyLines.length === 0) {
      receivedAt = timeM[1].trim();
    } else {
      bodyLines.push(line);
    }
  }

  return {
    sender,
    message: (bodyLines.join('\n').trim() || trimmed),
    receivedAt,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const urlObj = new URL(req.url);
  const expectedApiKey = (Deno.env.get('SMS_WEBHOOK_API_KEY') || '').trim();
  const providedApiKey = (req.headers.get('x-api-key') || urlObj.searchParams.get('key') || '').trim();

  if (!expectedApiKey || !providedApiKey || providedApiKey !== expectedApiKey) {
    return jsonResponse({ error: 'Invalid API Key' }, 401);
  }

  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  const rawBody = await req.text();
  const { sender, message: rawMessage, receivedAt } = extractPayloadFromRaw(rawBody, contentType);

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
