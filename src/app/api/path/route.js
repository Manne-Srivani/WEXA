import { NextResponse } from 'next/server';
import { runQuery, getCredentialsFromHeaders } from '../../../lib/neo4j';

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const startName = searchParams.get('start') || '';
  const endName = searchParams.get('end') || '';
  const creds = getCredentialsFromHeaders(req.headers);

  if (!startName || !endName) {
    return NextResponse.json(
      { error: 'INVALID_PARAMETERS', message: 'Both start and end parameters are required.' },
      { status: 400 }
    );
  }

  const query = `
    MATCH (start) WHERE start.name = $startName OR start.id = $startName
    MATCH (end) WHERE end.name = $endName OR end.id = $endName
    MATCH path = shortestPath((start)-[:RELATED_TO|IS_A|MENTIONS|CITED_BY*..5]-(end))
    RETURN path
  `;

  const res = await runQuery(query, { startName, endName }, creds);

  if (res.error) {
    return NextResponse.json(
      { error: res.error, message: res.message },
      { status: 200 }
    );
  }

  const nodesMap = new Map();
  const linksMap = new Map();

  const getNodeId = (node) => {
    if (!node) return null;
    const labels = node.labels || [];
    const props = node.properties || {};
    return labels.includes('Document') ? props.id : props.name;
  };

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
      nodesMap.set(id, { id, label, type, properties: props });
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

  if (res.records && res.records.length > 0) {
    const pathObj = res.records[0].get('path');
    
    if (pathObj) {
      // 1. Add start node
      addNode(pathObj.start);
      
      // 2. Process all segments in the path
      if (pathObj.segments && pathObj.segments.length > 0) {
        for (const segment of pathObj.segments) {
          const sId = addNode(segment.start);
          const tId = addNode(segment.end);
          if (sId && tId) {
            addLink(sId, tId, segment.relationship.type, segment.relationship.properties);
          }
        }
      }
    }
  }

  return NextResponse.json({
    nodes: Array.from(nodesMap.values()),
    links: Array.from(linksMap.values())
  });
}
