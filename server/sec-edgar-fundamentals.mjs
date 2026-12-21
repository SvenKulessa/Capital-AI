/** Read-only SEC annual company facts; public filing data, not a quotation feed. */
const ORIGIN='https://data.sec.gov';
const MAX_BYTES=12*1024*1024;
const DAY=86400000;
const ACCESSION=/^\d{10}-\d{2}-\d{6}$/;
function date(value) {
  return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
}
export function normalizeCik(value) {
  if(typeof value==='number' && Number.isSafeInteger(value)) value=String(value);
  if(typeof value!=='string' || !/^\d{1,10}$/.test(value) || Number(value)<1) {
    throw Error('EDGAR_INVALID_CIK');
  }
  return value.padStart(10,'0');
}
function pick(facts,tags,end,asOf,annual,cik) {
  for (const tag of tags) {
    const rows=(Array.isArray(facts[tag]?.units?.USD)?facts[tag].units.USD:[]).filter(row=>{
      if(!row || row.end!==end || !date(row.filed) || row.filed>asOf ||
        row.filed<=end || !ACCESSION.test(row.accn??'') ||
        !['10-K','10-K/A'].includes(row.form) || !Number.isSafeInteger(row.val)) return false;
      if(!annual) return !row.start;
      const days=(Date.parse(row.end)-Date.parse(row.start))/DAY;
      return date(row.start) && days>=350 && days<=380;
    }).sort((a,b)=>b.filed.localeCompare(a.filed)||b.accn.localeCompare(a.accn));
    if(!rows.length) continue;
    const a=rows[0];
    // Do not guess corrections when facts in the newest filing disagree.
    if(rows.some(b=>b.filed===a.filed && (b.val!==a.val || b.start!==a.start))) return null;
    return {value:a.val,unit:'USD',concept:'us-gaap:'+tag,start:a.start??null,end,
      filed:a.filed,accession:a.accn,source:'https://www.sec.gov/Archives/edgar/data/'+Number(cik)+'/'+a.accn.replaceAll('-','')+'/'};
  }
  return null;
}
export function normalizeAnnualCompanyFacts(raw,{cik,asOf}) {
  const identity=normalizeCik(cik);
  if(!date(asOf) || normalizeCik(raw?.cik)!==identity) throw Error('EDGAR_IDENTITY_OR_DATE_MISMATCH');
  const g=raw?.facts?.['us-gaap']??{};
  const rows=Array.isArray(g.Assets?.units?.USD)?g.Assets.units.USD:[];
  const end=rows.filter(r=>r && !r.start && date(r.end) && date(r.filed) && r.end<r.filed &&
    r.filed<=asOf && ['10-K','10-K/A'].includes(r.form) && ACCESSION.test(r.accn??'')).map(r=>r.end).sort().at(-1);
  const fields={
    revenue:[['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet'],true],
    netIncome:[['NetIncomeLoss'],true],
    assets:[['Assets'],false],
    equity:[['StockholdersEquity'],false],
    operatingCashFlow:[['NetCashProvidedByUsedInOperatingActivities'],true],
    cashCapitalExpenditure:[['PaymentsToAcquirePropertyPlantAndEquipment'],true],
  };
  const metrics={};
  if(end && Date.parse(asOf)-Date.parse(end)<=550*DAY) for(const [name,[tags,annual]] of Object.entries(fields)){
    const row=pick(g,tags,end,asOf,annual,identity);
    if(row) metrics[name]=row;
  }
  const missing=Object.keys(fields).filter(key=>!Object.hasOwn(metrics,key));
  const ocf=metrics.operatingCashFlow, capex=metrics.cashCapitalExpenditure;
  const comparable=ocf && capex && ocf.start===capex.start && ocf.accession===capex.accession && capex.value>=0;
  const fcf=comparable?ocf.value-capex.value:null;
  return {schema:'CAPITAL_AI_SEC_ANNUAL_FACTS@1',provider:'SEC_EDGAR',cik:identity,asOf,end:end??null,
    status:!end?'BLOCKED_NO_ANNUAL_FILING':Date.parse(asOf)-Date.parse(end)>550*DAY?'BLOCKED_STALE_FILING':
      missing.length?'PARTIAL':'FUNDAMENTALS_AVAILABLE',metrics,missing,
    freeCashFlow:fcf!==null && Number.isSafeInteger(fcf)?{value:fcf,unit:'USD',method:'Operating cash flow minus reported cash PP&E purchases',
      inputConcepts:[ocf.concept,capex.concept]}:null,
    valuation:{status:'BLOCKED_PRICE_SOURCE_REQUIRED',score:null}};
}
export function createEdgarCompanyFactsReader({contact,fetchImpl=fetch}={}) {
  if(typeof contact!=='string' || !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(contact)) throw Error('EDGAR_CONTACT_REQUIRED');
  let nextRequestAt=0, busy=false;
  return async ({cik,asOf})=>{
    const identity=normalizeCik(cik);
    if(!date(asOf)) throw Error('EDGAR_INVALID_DATE');
    // Conservative, explicit single-worker local budget. Shared activation needs global rate coordination.
    if(busy || Date.now()<nextRequestAt) throw Error('EDGAR_LOCAL_RATE_LIMIT');
    busy=true; nextRequestAt=Date.now()+1000;
    try {
      const response=await fetchImpl(ORIGIN+'/api/xbrl/companyfacts/CIK'+identity+'.json',{
        headers:{'User-Agent':'CAPITAL-AI Fundamentals Pilot '+contact,Accept:'application/json'},redirect:'error',
        signal:AbortSignal.timeout(12000),
      });
      if(!response.ok){await response.body?.cancel();throw Error('EDGAR_HTTP_'+response.status);}
      if(!response.headers.get('content-type')?.toLowerCase().includes('application/json')||
        Number(response.headers.get('content-length'))>MAX_BYTES || !response.body) {
        await response.body?.cancel();throw Error('EDGAR_UNEXPECTED_PAYLOAD');
      }
      const chunks=[];let total=0;
      const body=response.body.getReader();
      try {
        for(;;) {
          const {value,done}=await body.read();
          if(done) break;
          total+=value.byteLength;
          if(total>MAX_BYTES){await body.cancel();throw Error('EDGAR_BODY_TOO_LARGE');}
          chunks.push(value);
        }
      } finally {body.releaseLock();}
      return normalizeAnnualCompanyFacts(JSON.parse(Buffer.concat(chunks).toString('utf8')),{cik:identity,asOf});
    } finally {busy=false;}
  };
}
