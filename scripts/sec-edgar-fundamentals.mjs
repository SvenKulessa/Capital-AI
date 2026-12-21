import { createEdgarCompanyFactsReader } from '../server/sec-edgar-fundamentals.mjs';
try {
  const [cik,asOf]=process.argv.slice(2);
  if(!cik || !asOf || process.argv.length!==4) throw Error('USAGE: node scripts/sec-edgar-fundamentals.mjs CIK YYYY-MM-DD');
  const read=createEdgarCompanyFactsReader({contact:process.env.SEC_EDGAR_CONTACT});
  process.stdout.write(JSON.stringify(await read({cik,asOf}),null,2)+'\n');
} catch(error) {
  console.error(error.message);
  process.exitCode=1;
}
