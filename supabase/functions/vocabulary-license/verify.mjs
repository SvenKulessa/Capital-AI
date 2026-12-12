// Only the authenticated application gateway calls this endpoint. Never trust a Ping as a grant.
export async function verifyPurchase(license, product, seller, email, fetcher = fetch) {
  if (!product || !seller || !email || !/^[A-Za-z0-9-]{12,128}$/.test(license)) return null;
  const response = await fetcher('https://api.gumroad.com/v2/licenses/verify', {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(5000),
    body:new URLSearchParams({product_id:product,license_key:license,increment_uses_count:'false'})
  });
  if (!response.ok) return null;
  const body = await response.json(), p = body?.purchase;
  if (body?.success !== true || !p || p.product_id !== product || p.seller_id !== seller ||
      typeof p.sale_id !== 'string' || !p.sale_id || p.email?.toLowerCase() !== email ||
      p.refunded !== false || p.chargebacked !== false || p.disputed !== false ||
      p.test != null && p.test !== false || p.subscription_id || p.license_key !== license ||
      p.currency !== 'eur' || !Number.isSafeInteger(p.price) || p.price <= 0 || p.quantity !== 1) return null;
  return {sale:p.sale_id};
}

export async function endpoint(request, env, fetcher = fetch) {
  const answer = (status, data={}) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
  const auth = env('VOCABULARY_BRIDGE_SECRET');
  if (request.method !== 'POST' || !auth || auth.length < 40 ||
      request.headers.get('authorization') !== 'Bearer '+auth) return answer(403);
  try {
    const {license,email} = await request.json();
    const result = await verifyPurchase(license,env('VOCABULARY_PRODUCT_ID'),env('VOCABULARY_SELLER_ID'),email,fetcher);
    return result ? answer(200,result) : answer(403);
  } catch { return answer(503); }
}
