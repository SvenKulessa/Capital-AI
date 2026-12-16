// Inactive synthetic authority fixture. Never use as a production authorizer.
// A stable lock key covers the entire synthetic tenant, including revocation.
export const AUTH_SQL = Object.freeze({
  shared: 'SELECT pg_catalog.pg_advisory_xact_lock_shared(1740356701, $1::integer) AS held',
  exclusive: 'SELECT pg_catalog.pg_advisory_xact_lock(1740356701, $1::integer) AS held',
  read: `SELECT generation, active FROM private.cai_e06_fixture_authority WHERE tenant_sha256=$1 AND operator_pin_sha256=$2 AND role=$3`,
  revoke: `UPDATE private.cai_e06_fixture_authority SET active=false, generation=generation+1 WHERE tenant_sha256=$1 AND operator_pin_sha256=$2 AND role=$3 RETURNING generation`
});
const hex = (v,n) => typeof v==='string' && v.length===n && /^[a-f0-9]+$/.test(v) && !/^0+$/.test(v);
function binding(value) {
  if (!value || !hex(value.tenantSha256,64) || !hex(value.operatorPinSha256,64) || !['A','B','C','D','E'].includes(value.role) || ![1,2].includes(value.lockKey)) throw Error('FIXTURE_BINDING_DENIED');
  // Keys are deliberately fixed, not selected by the request or generation.
  if (value.tenantSha256 !== (value.lockKey===1?'a':'b').repeat(64)) throw Error('FIXTURE_BINDING_DENIED');
  return Object.freeze({tenantSha256:value.tenantSha256,operatorPinSha256:value.operatorPinSha256,role:value.role,lockKey:value.lockKey});
}
const params = b => [b.tenantSha256,b.operatorPinSha256,b.role];
export function createFixtureAuthorityAuthorizer(trustedBinding) {
  const b=binding(trustedBinding);
  return async (tx,scope) => {
    if (!scope || scope.tenantSha256!==b.tenantSha256 || scope.operatorPinSha256!==b.operatorPinSha256 || scope.role!==b.role || !Number.isSafeInteger(scope.generation) || scope.generation<1) return false;
    // Separate statements are mandatory under READ COMMITTED: acquire the lock,
    // THEN obtain a fresh snapshot after any preceding revocation has committed.
    await tx.query(AUTH_SQL.shared,[b.lockKey]);
    const {rows}=await tx.query(AUTH_SQL.read,params(b));
    return rows?.length===1 && (rows[0].active===true||rows[0].active==='t') && String(rows[0].generation)===String(scope.generation);
  };
}
export function createFixtureRevoker(trustedBinding) {
  const b=binding(trustedBinding);
  // Caller must supply the independently privileged fixture admin transaction.
  return async tx => {
    await tx.query(AUTH_SQL.exclusive,[b.lockKey]);
    const {rows}=await tx.query(AUTH_SQL.revoke,params(b));
    if(rows?.length!==1)throw Error('FIXTURE_REVOKE_DENIED');
    return rows[0].generation;
  };
}
