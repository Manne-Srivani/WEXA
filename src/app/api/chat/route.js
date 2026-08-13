import { NextResponse } from 'next/server';
import { runQuery, getCredentialsFromHeaders } from '../../../lib/neo4j';

export async function POST(req) {
  try {
    const { message } = await req.json();
    const creds = getCredentialsFromHeaders(req.headers);
    
    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }
    
    // 1. Detect mentioned entities in the message via a fast case-insensitive match
    const detectQuery = `
      MATCH (e:Entity)
      WHERE toLower($message) CONTAINS toLower(e.name)
      RETURN e.name AS name
    `;
    const detectRes = await runQuery(detectQuery, { message }, creds);
    const detected = (detectRes.records || []).map(r => r.get('name'));
    
    let graphQuery = '';
    let graphParams = {};
    let isPath = false;
    
    if (detected.length >= 2) {
      isPath = true;
      const start = detected[0];
      const end = detected[1];
      graphQuery = `
        MATCH (start) WHERE start.name = $start OR start.id = $start
        MATCH (end) WHERE end.name = $end OR end.id = $end
        MATCH path = shortestPath((start)-[:RELATED_TO|IS_A|MENTIONS|CITED_BY*..5]-(end))
        RETURN path
      `;
      graphParams = { start, end };
    } else {
      const term = detected.length === 1 ? detected[0] : message;
      graphQuery = `
        MATCH (e:Entity)
        WHERE toLower(e.name) CONTAINS toLower($term) OR toLower($term) CONTAINS toLower(e.name)
        OPTIONAL MATCH (e)-[r:RELATED_TO]-(other:Entity)
        OPTIONAL MATCH (e)-[isa:IS_A]->(c:Concept)
        OPTIONAL MATCH (d:Document)-[:MENTIONS]->(e)
        RETURN e, r, other, isa, c, d
      `;
      graphParams = { term };
    }
    
    // Run the actual graph retrieval query
    const dbRes = await runQuery(graphQuery, graphParams, creds);
    if (dbRes.error) {
      return NextResponse.json({ error: dbRes.error, message: dbRes.message });
    }
    
    // Parse nodes & relationships into structured format (same as /api/search and /api/path)
    const nodesMap = new Map();
    const linksMap = new Map();
    const documents = [];
    const entities = [];
    const concepts = [];
    const relationships = [];
    
    const addNode = (node) => {
      if (!node) return null;
      const labels = node.labels || [];
      const props = node.properties || {};
      const id = labels.includes('Document') ? props.id : props.name;
      const label = labels.includes('Document') ? props.title : props.name;
      const type = labels.includes('Document') ? 'Document' : (labels.includes('Concept') ? 'Concept' : 'Entity');
      
      if (!nodesMap.has(id)) {
        const nodeData = { id, label, type, properties: props };
        nodesMap.set(id, nodeData);
        if (type === 'Document') documents.push(props);
        if (type === 'Entity') entities.push(props);
        if (type === 'Concept') concepts.push(props);
      }
      return id;
    };
    
    const addLink = (sourceId, targetId, type, props = {}) => {
      if (!sourceId || !targetId) return;
      const key = `${sourceId}-${targetId}-${type}`;
      if (!linksMap.has(key)) {
        linksMap.set(key, { source: sourceId, target: targetId, type, properties: props });
        relationships.push({ source: sourceId, target: targetId, type, context: props.context, weight: props.weight });
      }
    };
    
    if (isPath) {
      if (dbRes.records && dbRes.records.length > 0) {
        const pathObj = dbRes.records[0].get('path');
        if (pathObj) {
          addNode(pathObj.start);
          if (pathObj.segments) {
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
    } else {
      for (const record of dbRes.records) {
        const e = record.get('e');
        const r = record.get('r');
        const other = record.get('other');
        const isa = record.get('isa');
        const c = record.get('c');
        const d = record.get('d');
        
        const eId = addNode(e);
        const otherId = addNode(other);
        if (eId && otherId && r) addLink(eId, otherId, 'RELATED_TO', r.properties);
        
        const cId = addNode(c);
        if (eId && cId && isa) addLink(eId, cId, 'IS_A');
        
        const dId = addNode(d);
        if (dId && eId) addLink(dId, eId, 'MENTIONS');
      }
    }
    
    const nodes = Array.from(nodesMap.values());
    const links = Array.from(linksMap.values());
    
    // 2. Build RAG system prompt
    let promptContext = '';
    if (nodes.length > 0) {
      promptContext += `RETIREVED GRAPH DATA CONTEXT:\n\n`;
      if (documents.length > 0) {
        promptContext += `Documents:\n` + documents.map(d => `- [Document ID: ${d.id}] Title: "${d.title}" by ${d.author}. Excerpt: "${d.content}"`).join('\n') + `\n\n`;
      }
      if (entities.length > 0) {
        promptContext += `Entities:\n` + entities.map(e => `- [Entity: ${e.name}] Type: ${e.type}. Description: ${e.description}`).join('\n') + `\n\n`;
      }
      if (concepts.length > 0) {
        promptContext += `Concepts:\n` + concepts.map(c => `- [Concept: ${c.name}] Definition: ${c.definition}`).join('\n') + `\n\n`;
      }
      if (relationships.length > 0) {
        promptContext += `Relationships:\n` + relationships.map(r => `- (${r.source}) -[:${r.type}]-> (${r.target}) ${r.context ? `(Context: ${r.context})` : ''}`).join('\n') + `\n\n`;
      }
    } else {
      promptContext += `No matching graph data was found for this query in CognoDB. Answer based on general knowledge but state that no graph context was found.`;
    }
    
    const systemPrompt = `You are a helpful and precise Graph-RAG AI Assistant.
Your task is to answer the user's question about AI architectures, papers, and history by utilizing ONLY the retrieved Knowledge Graph context below.

${promptContext}

Instructions:
1. Synthesize a concise, friendly, and natural explanation.
2. Keep your answer focused on explaining the connections shown in the graph data.
3. Highlight/bold the entities (e.g. **Claude**, **Transformer**) and cite the source papers/documents (e.g. *"Attention Is All You Need"*) in your text.
4. If the graph data does not contain the answer to the user's question, clearly state that you do not have sufficient information in the graph to answer fully, but give a brief general explanation.`;
    
    // 3. Call LLM (OpenAI or Gemini) or Mock Fallback
    let answerText = '';
    const openAIKey = process.env.OPENAI_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;
    
    if (openAIKey) {
      try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${openAIKey}`
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: message }
            ],
            temperature: 0.3
          })
        });
        
        const data = await response.json();
        if (data.error) {
          throw new Error(data.error.message || 'OpenAI API error');
        }
        answerText = data.choices[0].message.content;
      } catch (err) {
        console.error('OpenAI fetch failed, falling back to mock:', err);
        answerText = `*(OpenAI Key Error, using local RAG model)*\n\n` + mockSynthesize(detected, isPath, documents, entities, concepts, relationships, message);
      }
    } else if (geminiKey) {
      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${geminiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [{ text: `${systemPrompt}\n\nUser Question: ${message}` }]
            }],
            generationConfig: { temperature: 0.3 }
          })
        });
        
        const data = await response.json();
        if (data.error) {
          throw new Error(data.error.message || `API error: ${JSON.stringify(data.error)}`);
        }
        if (data.candidates && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0].text) {
          answerText = data.candidates[0].content.parts[0].text;
        } else {
          console.error('Gemini API details response:', JSON.stringify(data));
          throw new Error('Gemini API returned empty response');
        }
      } catch (err) {
        console.error('Gemini fetch failed, falling back to mock:', err);
        answerText = `*(Gemini Key Error, using local RAG model)*\n\n` + mockSynthesize(detected, isPath, documents, entities, concepts, relationships, message);
      }
    } else {
      // Local Heuristic Mock Fallback
      answerText = mockSynthesize(detected, isPath, documents, entities, concepts, relationships, message);
    }
    
    return NextResponse.json({
      text: answerText,
      graph: { nodes, links },
      cypher: graphQuery,
      prompt: systemPrompt,
      isPath,
      detected
    });
    
  } catch (error) {
    console.error('Chat API failure:', error);
    return NextResponse.json({ error: 'CHAT_FAILED', message: error.message }, { status: 500 });
  }
}

// Local mock RAG synthesizer function
function mockSynthesize(detected, isPath, documents, entities, concepts, relationships, message) {
  if (entities.length === 0) {
    return `I searched the CognoDB Knowledge Graph but couldn't find any matching nodes or relationships for your query. 
    
Try searching for terms in our seed database:
- **Models**: **GPT-3**, **Claude**, **BERT**, **LLaMA**
- **Architectures & Mechanisms**: **Transformer**, **Self-Attention**, **RAG**, **Graph-RAG**
- **People / Methods**: **Vaswani**, **Constitutional AI**`;
  }
  
  if (isPath && detected.length >= 2) {
    const start = detected[0];
    const end = detected[1];
    
    const steps = [];
    let current = start;
    const visited = new Set([start]);
    
    for (let i = 0; i < 5; i++) {
      const rel = relationships.find(r => 
        (r.source === current && !visited.has(r.target)) || 
        (r.target === current && !visited.has(r.source))
      );
      if (rel) {
        const next = rel.source === current ? rel.target : rel.source;
        const ctxText = rel.context ? ` ("${rel.context}")` : '';
        steps.push(`**${current}** is connected to **${next}** via \`${rel.type}\`${ctxText}`);
        current = next;
        visited.add(next);
        if (current === end) break;
      }
    }
    
    return `I discovered a semantic connection path between **${start}** and **${end}** inside CognoDB:\n\n` + 
      steps.map(s => `- ${s}`).join('\n') + 
      `\n\nThis multi-hop retrieval demonstrates how graph connections bridge isolated facts (such as linking a model to a mechanism through the shared Transformer architecture).`;
  }
  
  // Single Entity search response
  const baseEnt = entities[0];
  const relatedList = relationships
    .filter(r => r.source === baseEnt.name || r.target === baseEnt.name)
    .map(r => {
      const other = r.source === baseEnt.name ? r.target : r.source;
      return `- Related to **${other}**: ${r.context || 'connected'}`;
    });
    
  const docList = documents.map(d => `- Mentioned in: *"${d.title}"* by ${d.author}`);
  
  return `### Graph-RAG Context for **${baseEnt.name}**\n\n` +
    `${baseEnt.description}\n\n` +
    `${relatedList.length > 0 ? `**Relationships:**\n${relatedList.join('\n')}\n\n` : ''}` +
    `${docList.length > 0 ? `**Sources:**\n${docList.join('\n')}` : ''}`;
}
