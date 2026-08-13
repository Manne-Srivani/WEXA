import { NextResponse } from 'next/server';
import { runQuery, getCredentialsFromHeaders } from '../../../lib/neo4j';

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const term = searchParams.get('q') || '';
  const creds = getCredentialsFromHeaders(req.headers);

  let query = '';
  let params = {};

  if (!term || term.trim() === '*' || term.trim().toLowerCase() === 'featured') {
    // Fetch featured/entire graph (limit nodes for safety on free tier)
    query = `
      MATCH (n)
      OPTIONAL MATCH (n)-[r]->(m)
      RETURN n, r, m LIMIT 150
    `;
  } else {
    // Search matching entities and their immediate neighborhood
    query = `
      MATCH (e:Entity)
      WHERE toLower($term) CONTAINS toLower(e.name) OR toLower(e.name) CONTAINS toLower($term)
      OPTIONAL MATCH (e)-[r:RELATED_TO]-(other:Entity)
      OPTIONAL MATCH (e)-[isa:IS_A]->(c:Concept)
      OPTIONAL MATCH (d:Document)-[:MENTIONS]->(e)
      RETURN e, r, other, isa, c, d
    `;
    params = { term };
  }

  const res = await runQuery(query, params, creds);

  if (res.error) {
    return NextResponse.json(
      { error: res.error, message: res.message },
      { status: 200 } // Return 200 so the UI can capture the error object gracefully
    );
  }

  const nodesMap = new Map();
  const linksMap = new Map();
  const matchedEntities = new Set();
  const documents = [];

  const addNode = (node) => {
    if (!node) return null;
    const labels = node.labels || [];
    const props = node.properties || {};
    
    let id = '';
    let label = '';
    let type = '';
    
    if (labels.includes('Document')) {
      id = props.id;
      label = props.title;
      type = 'Document';
    } else if (labels.includes('Entity')) {
      id = props.name;
      label = props.name;
      type = 'Entity';
    } else if (labels.includes('Concept')) {
      id = props.name;
      label = props.name;
      type = 'Concept';
    } else {
      return null;
    }

    if (!nodesMap.has(id)) {
      const nodeData = { id, label, type, properties: props };
      nodesMap.set(id, nodeData);
      
      if (type === 'Document') {
        documents.push(props);
      }
    }
    return id;
  };

  const addLink = (sourceId, targetId, type, props = {}) => {
    if (!sourceId || !targetId) return;
    const key = `${sourceId}-${targetId}-${type}`;
    if (!linksMap.has(key)) {
      linksMap.set(key, {
        source: sourceId,
        target: targetId,
        type,
        properties: props
      });
    }
  };

  // Helper to parse Neo4j node/relationship objects from records
  for (const record of res.records) {
    if (!term || term.trim() === '*' || term.trim().toLowerCase() === 'featured') {
      // General match query
      const n = record.get('n');
      const r = record.get('r');
      const m = record.get('m');
      
      const nId = addNode(n);
      const mId = addNode(m);
      
      if (nId && mId && r) {
        addLink(nId, mId, r.type, r.properties);
      }
    } else {
      // Search query
      const e = record.get('e');
      const r = record.get('r');
      const other = record.get('other');
      const isa = record.get('isa');
      const c = record.get('c');
      const d = record.get('d');
      
      const eId = addNode(e);
      if (eId) {
        matchedEntities.add(eId);
      }
      
      const otherId = addNode(other);
      if (eId && otherId && r) {
        addLink(eId, otherId, 'RELATED_TO', r.properties);
      }
      
      const cId = addNode(c);
      if (eId && cId && isa) {
        addLink(eId, cId, 'IS_A');
      }
      
      const dId = addNode(d);
      if (dId && eId) {
        addLink(dId, eId, 'MENTIONS');
      }
    }
  }

  return NextResponse.json({
    nodes: Array.from(nodesMap.values()),
    links: Array.from(linksMap.values()),
    matchedEntities: Array.from(matchedEntities),
    documents: documents
  });
}
