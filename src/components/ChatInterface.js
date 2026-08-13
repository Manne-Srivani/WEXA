'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Send, Sparkles, Terminal, Code, HelpCircle, ArrowRight } from 'lucide-react';

const SAMPLE_QUERIES = [
  { label: "Connect Claude to Self-Attention", text: "How is Claude related to Self-Attention?" },
  { label: "What is Graph-RAG?", text: "Explain what Graph-RAG is and its components" },
  { label: "Who is Vaswani?", text: "Who is Vaswani and what did they build?" },
  { label: "Citation chain of BERT", text: "Show how BERT citations connect to other works" }
];

export default function ChatInterface({ onSearch, customCredentials }) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: "Hello! I am your Graph-RAG Assistant. Ask me questions about AI history and architectures. I will query the CognoDB knowledge graph, visualize the connections, and explain the relationships.",
      isWelcome: true
    }
  ]);
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const getHeaders = () => {
    const headers = { 'Content-Type': 'application/json' };
    if (customCredentials?.uri && customCredentials?.password) {
      headers['x-database-uri'] = customCredentials.uri;
      headers['x-database-password'] = customCredentials.password;
    }
    return headers;
  };

  // Local entity detector to intelligently route between search and pathfinding
  const detectEntities = (text) => {
    const lowerText = text.toLowerCase();
    const entities = [
      "Transformer", "Self-Attention", "GPT-3", "BERT", "Claude", 
      "LLaMA", "RAG", "Constitutional AI", "Vaswani", 
      "Vector Search", "Knowledge Graph", "Graph-RAG"
    ];
    
    return entities.filter(ent => lowerText.includes(ent.toLowerCase()));
  };

  const handleQuery = async (queryText) => {
    if (!queryText.trim() || loading) return;
    
    setLoading(true);
    setInput('');
    
    // Add user message
    const userMsg = { id: `msg-${Date.now()}`, role: 'user', text: queryText };
    setMessages(prev => [...prev, userMsg]);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ message: queryText })
      });
      
      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.message || data.error);
      }

      // Add assistant message
      const assistantMsg = {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        text: data.text,
        cypher: data.cypher,
        prompt: data.prompt
      };
      
      setMessages(prev => [...prev, assistantMsg]);
      
      // Update graph visualization
      if (data.graph) {
        onSearch(
          data.graph, 
          data.isPath ? null : data.detected[0], // Active node id (if single search)
          data.detected // Matched entities
        );
      }

    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        text: `⚠️ **Database Connection Error**\n\nI was unable to retrieve data from CognoDB.\n\n**Reason**: ${error.message || 'The database is unreachable.'}\n\nPlease check your credentials in the bottom-left panel.`,
        isError: true
      }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="chat-container">
      {/* Scrollable conversation history */}
      <div className="chat-history">
        {messages.map((msg) => (
          <div key={msg.id} className={`chat-message-group ${msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}`} style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start', margin: '4px 0' }}>
            <div className={`chat-message ${msg.role}`}>
              {/* Message text */}
              <div className="markdown-body" style={{ whiteSpace: 'pre-line' }}>
                {msg.text}
              </div>

              {/* Cypher Query Details Expandable Block */}
              {msg.cypher && (
                <div style={{ marginTop: '12px', borderTop: '1px solid hsl(var(--border-color))', paddingTop: '8px' }}>
                  <details style={{ cursor: 'pointer' }}>
                    <summary style={{ fontSize: '0.75rem', fontWeight: '600', color: 'hsl(var(--clr-cyan))', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Terminal size={12} />
                      Show Cypher Query & RAG Context
                    </summary>
                    
                    <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div>
                        <div style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', marginBottom: '2px', fontFamily: 'var(--font-mono)' }}>CYPHER QUERY:</div>
                        <pre style={{ 
                          backgroundColor: 'hsl(var(--bg-base))', 
                          padding: '8px', 
                          borderRadius: '4px', 
                          fontSize: '0.75rem', 
                          fontFamily: 'var(--font-mono)', 
                          overflowX: 'auto',
                          border: '1px solid hsl(var(--border-color))',
                          color: 'hsl(var(--text-primary))'
                        }}>
                          {msg.cypher}
                        </pre>
                      </div>
                      
                      {msg.prompt && (
                        <div>
                          <div style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', marginBottom: '2px', fontFamily: 'var(--font-mono)' }}>PROMPT CONTEXT INJECTED (GRAPH-RAG):</div>
                          <pre style={{ 
                            backgroundColor: 'hsl(var(--bg-base))', 
                            padding: '8px', 
                            borderRadius: '4px', 
                            fontSize: '0.7rem', 
                            fontFamily: 'var(--font-mono)', 
                            overflowX: 'auto',
                            maxHeight: '120px',
                            overflowY: 'auto',
                            border: '1px solid hsl(var(--border-color))',
                            color: 'hsl(var(--text-secondary))'
                          }}>
                            {msg.prompt}
                          </pre>
                        </div>
                      )}
                    </div>
                  </details>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start" style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div className="chat-message assistant" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div className="spinner" />
              <span>Querying CognoDB Graph...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested chips for quick testing */}
      {messages.length === 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          {SAMPLE_QUERIES.map((q, idx) => (
            <button 
              key={idx} 
              className="btn" 
              style={{ fontSize: '0.75rem', padding: '6px 10px', display: 'flex', alignItems: 'center', gap: '4px' }}
              onClick={() => handleQuery(q.text)}
            >
              <Sparkles size={10} className="text-indigo-400" />
              {q.label}
            </button>
          ))}
        </div>
      )}

      {/* Input area */}
      <form onSubmit={(e) => { e.preventDefault(); handleQuery(input); }} className="chat-input-area">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question (e.g., 'How is Claude related to Attention?')..."
          className="input-field"
          disabled={loading}
        />
        <button type="submit" className="btn btn-primary" disabled={loading || !input.trim()} style={{ minWidth: '40px', padding: '10px' }}>
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
