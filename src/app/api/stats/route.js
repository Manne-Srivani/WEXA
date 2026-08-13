import { NextResponse } from 'next/server';
import { runQuery, getCredentialsFromHeaders } from '../../../lib/neo4j';

export async function GET(req) {
  const creds = getCredentialsFromHeaders(req.headers);
  
  const query = `
    OPTIONAL MATCH (d:Document)
    WITH count(distinct d) AS docCount
    OPTIONAL MATCH (e:Entity)
    WITH docCount, count(distinct e) AS entCount
    OPTIONAL MATCH (c:Concept)
    WITH docCount, entCount, count(distinct c) AS conCount
    OPTIONAL MATCH ()-[r]->()
    RETURN docCount, entCount, conCount, count(r) AS relCount
  `;
  
  const res = await runQuery(query, {}, creds);
  
  if (res.error) {
    return NextResponse.json(
      { error: res.error, message: res.message },
      { status: res.error === 'DATABASE_UNCONFIGURED' ? 200 : 500 } // Return 200 with error property so UI handles it gracefully
    );
  }
  
  if (!res.records || res.records.length === 0) {
    return NextResponse.json({
      documents: 0,
      entities: 0,
      concepts: 0,
      relationships: 0
    });
  }
  
  const record = res.records[0];
  
  const getInt = (fieldName) => {
    const val = record.get(fieldName);
    if (!val) return 0;
    if (typeof val === 'number') return val;
    if (typeof val.toNumber === 'function') return val.toNumber();
    return parseInt(val.toString(), 10) || 0;
  };
  
  const uri = creds?.uri || process.env.COGNODB_URI || 'default';
  const host = uri.includes('://') ? uri.split('://')[1] : uri;

  return NextResponse.json({
    documents: getInt('docCount'),
    entities: getInt('entCount'),
    concepts: getInt('conCount'),
    relationships: getInt('relCount'),
    host: host
  });
}
