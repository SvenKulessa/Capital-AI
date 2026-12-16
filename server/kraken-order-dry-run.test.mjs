import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createKrakenOrderDryRun } from './kraken-order-dry-run.mjs';

const env = {
  TRADING_CONFIRMATION_SECRET: '0123456789abcdef0123456789abcdef',
  KRAKEN_DRY_RUN_MAX_QUOTE_NOTIONAL: '1000',
};

function req(body, origin = 'https://capital-ai.online') {
  const stream = Readable.from(body == null ? [] : [Buffer.from(JSON.stringify(body))]);
  stream.method = 'POST';
  stream.headers = { origin, 'content-type': 'application/json' };
  return stream;
}
function res() {
  return { setHeader(){}, writeHead(){}, end(){} };
}
function json(response, status, body) {
  response.status = status;
  response.payload = body;
}
const auth = {
  sameOrigin: request => request.headers.origin === 'https://capital-ai.online',
  verify: async () => ({ userId: '00000000-0000-4000-8000-000000000001' }),
};
const baseOrder = {
  idempotencyKey: 'order-test-0001',
  pair: 'XBTEUR',
  quoteCurrency: 'EUR',
  side: 'buy',
  orderType: 'limit',
  volume: '0.01',
  price: '30000',
  riskQuoteAmount: '350',
};

async function invoke(handler, path, body, origin) {
  const response = res();
  await handler.handle(req(body, origin), response, new URL('https://capital-ai.online' + path), json, 'req-test-1');
  return response;
}

test('DEC03: preview and confirmation remain retired with valid legacy configuration', async () => {
  let calls=0;
  const handler=createKrakenOrderDryRun({env,auth,vault:{readKrakenSpotTradingCredential:async()=>{calls++;throw Error('unexpected');}},fetchImpl:async()=>{calls++;throw Error('unexpected');},audit:()=>{calls++;}});
  for(const suffix of ['preview','confirm']){
    const result=await invoke(handler,'/api/market/trading/kraken/spot/'+suffix,baseOrder);
    assert.equal(result.status,410);
    assert.equal(result.payload.error,'kraken_permanently_disabled');
    assert.equal(result.payload.confirmationToken,undefined);
  }
  for(const family of ['spot','futures']){
    const response=res();const request=req(null);request.method='GET';
    await handler.handle(request,response,new URL('https://capital-ai.online/api/market/trading/kraken/'+family+'/readiness'),json);
    assert.equal(response.status,200);
    assert.equal(response.payload.liveExecutionEnabled,false);
    if(family==='spot'){assert.equal(response.payload.previewEnabled,false);assert.equal(response.payload.providerValidationEnabled,false);}
    else assert.equal(response.payload.credentialCapabilitySupported,false);
  }
  assert.equal(calls,0);
});

