import { NextResponse } from 'next/server';
import { runQuery, getCredentialsFromHeaders } from '../../../lib/neo4j';

export async function POST(req) {
  try {
    const { query, params } = await req.json();
    const creds = getCredentialsFromHeaders(req.headers);
    
    if (!query) {
      return NextResponse.json({ error: 'Query is required' }, { status: 400 });
    }
    
    const res = await runQuery(query, params || {}, creds);
    
    if (res.error) {
      return NextResponse.json({ error: res.error, message: res.message });
    }
    
    const nodesMap = new Map();
    const linksMap = new Map();
    
    const addNode = (node) => {
      if (!node || !node.labels) return null;
      const labels = node.labels;
      const props = node.properties || {};
      const id = labels.includes('Document') ? props.id : props.name;
      const label = labels.includes('Document') ? props.title : props.name;
      const type = labels.includes('Document') ? 'Document' : (labels.includes('Concept') ? 'Concept' : 'Entity');
      if (!nodesMap.has(id)) {
        nodesMap.set(id, { id, label, type, properties: props });
      }
      return id;
    };
    
    const addLink = (sourceId, targetId, type, props = {}) => {
      if (!sourceId || !targetId) return;
      const key = `${sourceId}-${targetId}-${type}`;
      if (!linksMap.has(key)) {
        linksMap.set(key, { source: sourceId, target: targetId, type, properties: props });
      }
    };
    
    // Parse any returned nodes/paths from columns
    for (const record of res.records) {
      for (const key of record.keys) {
        const val = record.get(key);
        if (val) {
          if (val.labels && val.properties) {
            addNode(val);
          }
          if (val.start && val.end && val.segments) {
            addNode(val.start);
            for (const seg of val.segments) {
              const sId = addNode(seg.start);
              const tId = addNode(seg.end);
              if (sId && tId) {
                addLink(sId, tId, seg.relationship.type, seg.relationship.properties);
              }
            }
          }
        }
      }
    }
    
    // Format records for response
    const rawData = res.records.map(record => {
      const obj = {};
      record.keys.forEach(k => {
        const val = record.get(k);
        if (val && typeof val.toNumber === 'function') {
          obj[k] = val.toNumber();
        } else if (val && val.properties) {
          obj[k] = { labels: val.labels, type: val.type, properties: val.properties };
        } else if (val && Array.isArray(val)) {
          obj[k] = val.map(item => item && typeof item.toNumber === 'function' ? item.toNumber() : item);
        } else {
          obj[k] = val;
        }
      });
      return obj;
    });
    
    return NextResponse.json({
      success: true,
      records: rawData,
      graph: nodesMap.size > 0 ? {
        nodes: Array.from(nodesMap.values()),
        links: Array.from(linksMap.values())
      } : null
    });
    
  } catch (error) {
    console.error('Custom Cypher query failed:', error);
    return NextResponse.json({ error: 'QUERY_FAILED', message: error.message }, { status: 500 });
  }
}
