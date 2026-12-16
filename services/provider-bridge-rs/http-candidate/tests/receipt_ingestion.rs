// Test-only adapter; no runtime linkage or persistent storage.
use rusqlite::{Connection, params};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::HashSet;

fn canonical(v: &Value) -> Result<String, String> {
    match v {
        Value::Object(o) => {
            let mut keys: Vec<_> = o.keys().collect();
            // ECMAScript JSON.stringify enumerates array-index keys first.
            let index = |s: &str| s.parse::<u32>().ok().filter(|n| *n != u32::MAX && n.to_string() == s);
            keys.sort_by(|a,b| match (index(a),index(b)) {
                (Some(x),Some(y)) => x.cmp(&y),
                (Some(_),None) => std::cmp::Ordering::Less,
                (None,Some(_)) => std::cmp::Ordering::Greater,
                (None,None) => a.encode_utf16().cmp(b.encode_utf16()),
            });
            let mut parts = Vec::new();
            for k in keys {
                parts.push(format!("{}:{}",serde_json::to_string(k).map_err(|e|e.to_string())?,canonical(&o[k])?));
            }
            Ok(format!("{{{}}}", parts.join(",")))
        }
        Value::Array(a) => Ok(format!("[{}]",a.iter().map(canonical).collect::<Result<Vec<_>,_>>()?.join(","))),
        Value::Number(n) => {
            let i=n.as_i64().ok_or("integer")?;
            if !(-9007199254740991..=9007199254740991).contains(&i) { return Err("integer".into()); }
            Ok(i.to_string())
        }
        _ => serde_json::to_string(v).map_err(|e|e.to_string()),
    }
}

// Strict lexical preflight before serde_json can discard duplicate keys or number spelling.
fn parse(raw: &str) -> Result<Value,String> {
    if raw.len()>262144 {return Err("size".into());}
    struct P<'a>{s:&'a [u8],i:usize,n:usize}
    impl P<'_>{
        fn ws(&mut self){while self.s.get(self.i).is_some_and(|c|matches!(c,b' '|b'\r'|b'\n'|b'\t')){self.i+=1;}}
        fn take(&mut self,c:u8)->Result<(),String>{self.ws();if self.s.get(self.i)!=Some(&c){return Err("syntax".into());}self.i+=1;Ok(())}
        fn string(&mut self)->Result<String,String>{
            self.ws();let start=self.i;self.take(b'"')?;
            while let Some(&c)=self.s.get(self.i){self.i+=1;if c==b'\\'{if self.i>=self.s.len(){return Err("escape".into());}self.i+=1;}else if c==b'"'{return serde_json::from_slice(&self.s[start..self.i]).map_err(|e|e.to_string());}}
            Err("string".into())
        }
        fn value(&mut self,d:usize)->Result<(),String>{
            self.n+=1;if d>16||self.n>20000{return Err("limit".into());}self.ws();
            match self.s.get(self.i).copied(){
                Some(b'{')=>{self.i+=1;self.ws();let mut keys=HashSet::new();if self.s.get(self.i)==Some(&b'}'){self.i+=1;return Ok(());}
                    loop{self.n+=1;if d+1>16||self.n>20000{return Err("limit".into());}let k=self.string()?;if matches!(k.as_str(),"__proto__"|"constructor"|"prototype")||!keys.insert(k){return Err("key".into());}self.take(b':')?;self.value(d+1)?;self.ws();if self.s.get(self.i)==Some(&b'}'){self.i+=1;break;}self.take(b',')?;}
                }
                Some(b'[')=>{self.i+=1;self.ws();if self.s.get(self.i)==Some(&b']'){self.i+=1;return Ok(());}loop{self.value(d+1)?;self.ws();if self.s.get(self.i)==Some(&b']'){self.i+=1;break;}self.take(b',')?;}}
                Some(b'"')=>{self.string()?;}
                Some(_)=>{let start=self.i;while self.s.get(self.i).is_some_and(|c|!matches!(c,b' '|b'\r'|b'\n'|b'\t'|b','|b']'|b'}')){self.i+=1;}let token=std::str::from_utf8(&self.s[start..self.i]).map_err(|e|e.to_string())?;if !matches!(token,"true"|"false"|"null"){let n=token.parse::<i64>().map_err(|_|"integer")?;if n.to_string()!=token||!(-9007199254740991..=9007199254740991).contains(&n){return Err("integer".into());}}}
                None=>return Err("syntax".into()),
            }Ok(())
        }
    }
    let mut p=P{s:raw.as_bytes(),i:0,n:0};p.value(0)?;p.ws();if p.i!=p.s.len(){return Err("trailing".into());}
    serde_json::from_str(raw).map_err(|e|e.to_string())
}
fn fixtures()->Value {serde_json::from_str(include_str!("../../../../scripts/analytics/workstream-e/golden-vectors.json")).unwrap()}
#[test] fn t26_t30_golden_vectors(){let f=fixtures();for v in f["vectors"].as_array().unwrap(){let actual=canonical(&parse(v["raw"].as_str().unwrap()).unwrap()).unwrap();let expected=v["canonical"].as_str().unwrap();assert_eq!(actual,expected);assert_eq!(Sha256::digest(actual.as_bytes()),Sha256::digest(expected.as_bytes()));}for v in f["invalid"].as_array().unwrap(){assert!(parse(v.as_str().unwrap()).is_err(),"{}",v);}}

fn db()->Connection{let c=Connection::open_in_memory().unwrap();c.execute_batch("CREATE TABLE receipts(repo TEXT NOT NULL, tenant TEXT NOT NULL, run TEXT NOT NULL, receipt TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(repo,tenant,run), UNIQUE(repo,tenant,receipt));").unwrap();c}
#[derive(Debug,PartialEq,Eq)] enum Decision{Insert,Skip,Deny}
fn admit(c:&Connection,tenant:&str,run:&str,receipt:&str,payload:&str)->Decision{
    let existing=c.query_row("SELECT receipt,payload FROM receipts WHERE repo=?1 AND tenant=?2 AND run=?3",params!["SvenKulessa/Capital-AI",tenant,run],|r|Ok((r.get::<_,String>(0)?,r.get::<_,String>(1)?)));
    match existing {Ok((r,p))=>return if r==receipt&&p==payload{Decision::Skip}else{Decision::Deny},Err(rusqlite::Error::QueryReturnedNoRows)=>{},Err(e)=>panic!("{e}")}
    let used:i64=c.query_row("SELECT count(*) FROM receipts WHERE repo=?1 AND tenant=?2 AND receipt=?3",params!["SvenKulessa/Capital-AI",tenant,receipt],|r|r.get(0)).unwrap();
    if used!=0{return Decision::Deny;}
    c.execute("INSERT INTO receipts VALUES (?1,?2,?3,?4,?5)",params!["SvenKulessa/Capital-AI",tenant,run,receipt,payload]).unwrap();Decision::Insert
}
fn count(c:&Connection)->i64{c.query_row("SELECT count(*) FROM receipts",[],|r|r.get(0)).unwrap()}
#[test] fn t31_first_insert(){let mut c=db();let t=c.transaction().unwrap();assert_eq!(admit(&t,"a","r","x","p"),Decision::Insert);t.commit().unwrap();assert_eq!(count(&c),1);}
#[test] fn t32_exact_replay(){let mut c=db();let t=c.transaction().unwrap();assert_eq!(admit(&t,"a","r","x","p"),Decision::Insert);assert_eq!(admit(&t,"a","r","x","p"),Decision::Skip);t.commit().unwrap();assert_eq!(count(&c),1);}
#[test] fn t33_payload_conflict(){let mut c=db();let t=c.transaction().unwrap();admit(&t,"a","r","x","p");assert_eq!(admit(&t,"a","r","x","q"),Decision::Deny);t.rollback().unwrap();assert_eq!(count(&c),0);}
#[test] fn t34_receipt_reuse(){let mut c=db();let t=c.transaction().unwrap();admit(&t,"a","r","x","p");assert_eq!(admit(&t,"a","s","x","p"),Decision::Deny);t.rollback().unwrap();}
#[test] fn t35_tenant_isolation(){let mut c=db();let t=c.transaction().unwrap();assert_eq!(admit(&t,"a","r","x","p"),Decision::Insert);assert_eq!(admit(&t,"b","r","x","p"),Decision::Insert);t.commit().unwrap();assert_eq!(count(&c),2);}
#[test] fn t36_atomic_rollback(){let mut c=db();{let t=c.transaction().unwrap();admit(&t,"a","r","x","p");t.commit().unwrap();}{let t=c.transaction().unwrap();admit(&t,"a","s","y","q");assert_eq!(admit(&t,"a","z","x","p"),Decision::Deny);t.rollback().unwrap();}assert_eq!(count(&c),1);}
