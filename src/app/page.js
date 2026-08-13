'use client';

import React, { useState, useEffect } from 'react';
import { 
  Database, Play, RefreshCw, Key, ShieldCheck, 
  HelpCircle, ServerCrash, Layers, Plus, 
  Info, ExternalLink, X, FileText, ChevronRight,
  Sparkles, Code
} from 'lucide-react';
import GraphVisualizer from '../components/GraphVisualizer';
import ChatInterface from '../components/ChatInterface';

export default function Home() {
  // Database credentials & connectivity state
  const [credentials, setCredentials] = useState({ uri: '', password: '' });
  const [dbStatus, setDbStatus] = useState('checking'); // checking | unconfigured | unreachable | connected | seeding | seeded
  const [dbErrorMessage, setDbErrorMessage] = useState('');
  
  // Dashboard statistics
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  
  // Graph visualization state
  const [graphData, setGraphData] = useState({ nodes: [], links: [] });
  const [activeNodeId, setActiveNodeId] = useState(null);
  const [matchedEntities, setMatchedEntities] = useState([]);
  
  // Detail drawer state for clicked nodes
  const [selectedNode, setSelectedNode] = useState(null);

  // Cypher Sandbox states
  const [sandboxQuery, setSandboxQuery] = useState('MATCH (n) RETURN n LIMIT 10');
  const [sandboxLoading, setSandboxLoading] = useState(false);
  const [sandboxResult, setSandboxResult] = useState(null);
  const [sandboxError, setSandboxError] = useState('');
  const [sandboxGraph, setSandboxGraph] = useState(null);

  // Draggable Split Pane State
  const [sidebarWidth, setSidebarWidth] = useState(420);
  const [isResizing, setIsResizing] = useState(false);

  const startResizing = (e) => {
    e.preventDefault();
    setIsResizing(true);
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isResizing) return;
      // Constraint sidebar width between 360px and 700px
      const newWidth = Math.max(360, Math.min(700, e.clientX));
      setSidebarWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  const runSandboxQuery = async () => {
    if (!sandboxQuery.trim() || sandboxLoading) return;
    setSandboxLoading(true);
    setSandboxError('');
    setSandboxResult(null);
    setSandboxGraph(null);
    
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (credentials.uri && credentials.password) {
        headers['x-database-uri'] = credentials.uri;
        headers['x-database-password'] = credentials.password;
      }
      
      const res = await fetch('/api/query', {
        method: 'POST',
        headers,
        body: JSON.stringify({ query: sandboxQuery })
      });
      
      const data = await res.json();
      if (data.error) {
        setSandboxError(data.message || data.error);
      } else {
        setSandboxResult(data.records);
        if (data.graph) {
          setSandboxGraph(data.graph);
        }
      }
    } catch (err) {
      setSandboxError('Failed to execute query.');
    } finally {
      setSandboxLoading(false);
    }
  };

  // Load credentials from localStorage on mount & initial connection check
  useEffect(() => {
    const savedUri = localStorage.getItem('cognoDB_uri') || '';
    const savedPassword = localStorage.getItem('cognoDB_password') || '';
    
    const initialCreds = { uri: savedUri, password: savedPassword };
    setCredentials(initialCreds);
    checkConnection(initialCreds);
  }, []);

  const checkConnection = async (creds = credentials) => {
    setStatsLoading(true);
    setDbStatus('checking');
    setDbErrorMessage('');
    
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (creds.uri && creds.password) {
        headers['x-database-uri'] = creds.uri;
        headers['x-database-password'] = creds.password;
      }
      
      const res = await fetch('/api/stats', { headers });
      const data = await res.json();
      
      if (data.error) {
        if (data.error === 'DATABASE_UNCONFIGURED') {
          setDbStatus('unconfigured');
        } else {
          setDbStatus('unreachable');
          setDbErrorMessage(data.message || 'Check connection details.');
        }
        setStats(null);
        setGraphData({ nodes: [], links: [] });
      } else {
        setDbStatus('connected');
        setStats(data);
        // Load initial graph
        loadGraph(creds);
      }
    } catch (err) {
      setDbStatus('unreachable');
      setDbErrorMessage('Failed to connect to backend api.');
      setStats(null);
    } finally {
      setStatsLoading(false);
    }
  };

  const loadGraph = async (creds = credentials) => {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (creds.uri && creds.password) {
        headers['x-database-uri'] = creds.uri;
        headers['x-database-password'] = creds.password;
      }
      const res = await fetch('/api/search?q=featured', { headers });
      const data = await res.json();
      if (!data.error) {
        setGraphData({ nodes: data.nodes, links: data.links });
      }
    } catch (err) {
      console.error('Failed to load initial graph:', err);
    }
  };

  const handleCredentialsChange = (e) => {
    const { name, value } = e.target;
    setCredentials(prev => ({ ...prev, [name]: value }));
  };

  const saveCredentials = () => {
    localStorage.setItem('cognoDB_uri', credentials.uri);
    localStorage.setItem('cognoDB_password', credentials.password);
    checkConnection(credentials);
  };

  const clearCredentials = () => {
    localStorage.removeItem('cognoDB_uri');
    localStorage.removeItem('cognoDB_password');
    const resetCreds = { uri: '', password: '' };
    setCredentials(resetCreds);
    checkConnection(resetCreds);
  };

  const triggerSeed = async () => {
    setDbStatus('seeding');
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (credentials.uri && credentials.password) {
        headers['x-database-uri'] = credentials.uri;
        headers['x-database-password'] = credentials.password;
      }
      
      const res = await fetch('/api/seed', { method: 'POST', headers });
      const data = await res.json();
      
      if (data.error) {
        setDbStatus('unreachable');
        setDbErrorMessage(data.message || 'Seeding failed.');
      } else {
        setDbStatus('connected');
        checkConnection(credentials); // Refresh statistics and load seeded graph
      }
    } catch (err) {
      setDbStatus('unreachable');
      setDbErrorMessage('Failed to trigger database seeding.');
    }
  };

  const handleChatSearch = (data, activeId, matched) => {
    setGraphData(data);
    setActiveNodeId(activeId);
    setMatchedEntities(matched);
  };

  const handleNodeClick = (node) => {
    setSelectedNode(node);
  };

  return (
    <div className="app-container">
      {/* Top Header */}
      <header className="app-header">
        <div className="brand-section">
          <h1 className="app-title">Graph-RAG Memory & Concept Explorer</h1>
        </div>
        
        {/* Status Indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))' }}>DB Status:</span>
          {dbStatus === 'checking' && (
            <span className="badge" style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'hsl(var(--text-muted))' }}>
              <RefreshCw size={10} className="animate-spin" /> Checking Connection
            </span>
          )}
          {dbStatus === 'connected' && (
            <span className="badge" style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', color: 'hsl(var(--clr-emerald))', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
              <ShieldCheck size={10} /> Online
            </span>
          )}
          {dbStatus === 'seeding' && (
            <span className="badge" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: 'hsl(var(--clr-amber))', border: '1px solid rgba(245, 158, 11, 0.2)' }}>
              <RefreshCw size={10} className="animate-spin" /> Seeding Database...
            </span>
          )}
          {dbStatus === 'unreachable' && (
            <span className="badge" style={{ backgroundColor: 'rgba(244, 63, 94, 0.1)', color: 'hsl(var(--clr-rose))', border: '1px solid rgba(244, 63, 94, 0.2)' }}>
              <ServerCrash size={10} /> Offline / Error
            </span>
          )}
          {dbStatus === 'unconfigured' && (
            <span className="badge" style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', color: 'hsl(var(--text-muted))' }}>
              <Key size={10} /> Credentials Required
            </span>
          )}
        </div>
      </header>

      {/* Main Workspace Split Layout */}
      <main className="app-main">
        
        {/* Left Control Sidebar */}
        <section className="sidebar" style={{ width: `${sidebarWidth}px`, flex: 'none' }}>
          <div className="sidebar-scrollable">
            
            {/* 1. Database Configuration Panel */}
            <div className="glass-panel">
              <div className="panel-header">
                <span>Database Connection</span>
                <Database size={14} className="text-slate-500" />
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {dbStatus === 'connected' && !credentials.uri ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'hsl(var(--clr-emerald))' }}>
                      <ShieldCheck size={18} />
                      <span style={{ fontWeight: '600', fontSize: '0.85rem' }}>Securely Connected</span>
                    </div>
                    <p style={{ fontSize: '0.78rem', color: 'hsl(var(--text-secondary))', lineHeight: '1.45' }}>
                      Online and connected using configuration secrets from your local <code>.env.local</code>.
                    </p>
                    {stats?.host && (
                      <div style={{ 
                        fontSize: '0.72rem', 
                        color: 'hsl(var(--clr-cyan))', 
                        fontFamily: 'var(--font-mono)', 
                        backgroundColor: 'hsl(var(--bg-base))', 
                        padding: '6px 8px', 
                        borderRadius: '4px', 
                        border: '1px solid hsl(var(--border-color))',
                        wordBreak: 'break-all'
                      }}>
                        HOST: {stats.host}
                      </div>
                    )}
                    
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px', marginTop: '6px' }}>
                      <button 
                        className="btn" 
                        style={{ fontSize: '0.75rem', padding: '6px 12px' }} 
                        onClick={() => setCredentials({ uri: 'bolt+s://' + (stats?.host || 'db-78c76c00.databases.cognodb.com'), password: '' })}
                      >
                        Override Connect
                      </button>
                      
                      {stats && stats.documents > 0 ? (
                        <button className="btn btn-primary" style={{ fontSize: '0.75rem', padding: '6px 12px' }} onClick={triggerSeed}>
                          <RefreshCw size={10} /> Re-seed
                        </button>
                      ) : (
                        <button 
                          className="btn btn-primary" 
                          style={{ fontSize: '0.75rem', padding: '6px 12px', backgroundColor: 'hsl(var(--clr-cyan))', boxShadow: 'var(--glow-cyan)' }} 
                          onClick={triggerSeed}
                        >
                          <Play size={10} /> Seed Data
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <label style={{ fontSize: '0.75rem', color: 'hsl(var(--text-secondary))', display: 'block', marginBottom: '4px' }}>CognoDB Bolt+s URI</label>
                      <input
                        type="text"
                        name="uri"
                        value={credentials.uri}
                        onChange={handleCredentialsChange}
                        placeholder={dbStatus === 'connected' && !credentials.uri ? "Connected (via .env.local)" : "bolt+s://<instance-id>.databases.cognodb.cloud"}
                        className="input-field"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                      />
                    </div>
                    
                    <div>
                      <label style={{ fontSize: '0.75rem', color: 'hsl(var(--text-secondary))', display: 'block', marginBottom: '4px' }}>Password</label>
                      <input
                        type="password"
                        name="password"
                        value={credentials.password}
                        onChange={handleCredentialsChange}
                        placeholder={dbStatus === 'connected' && !credentials.password ? "•••••••••••••••• (Active)" : "Database user 'cognodb' password"}
                        className="input-field"
                      />
                    </div>

                    {dbStatus === 'connected' && !credentials.uri && (
                      <div style={{ fontSize: '0.72rem', color: 'hsl(var(--clr-emerald))', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                        <ShieldCheck size={12} /> Connected using .env.local secrets
                      </div>
                    )}

                    {dbErrorMessage && (
                      <div style={{ fontSize: '0.75rem', color: 'hsl(var(--clr-rose))', backgroundColor: 'hsl(var(--clr-rose) / 0.1)', padding: '8px', borderRadius: '4px', border: '1px solid hsl(var(--clr-rose) / 0.2)' }}>
                        {dbErrorMessage}
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px', marginTop: '4px' }}>
                      <button className="btn btn-primary" onClick={saveCredentials} disabled={dbStatus === 'seeding'}>
                        Connect
                      </button>
                      {(credentials.uri || credentials.password) && (
                        <button className="btn" onClick={clearCredentials} title="Clear saved credentials" disabled={dbStatus === 'seeding'}>
                          Clear
                        </button>
                      )}
                    </div>

                    {dbStatus === 'connected' && (!stats || stats.documents === 0) && (
                      <div style={{ marginTop: '8px', borderTop: '1px solid hsl(var(--border-color))', paddingTop: '10px' }}>
                        <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', marginBottom: '8px' }}>
                          Database is connected but empty. Load seed data to visualize.
                        </p>
                        <button className="btn btn-primary" style={{ width: '100%', backgroundColor: 'hsl(var(--clr-cyan))', boxShadow: 'var(--glow-cyan)' }} onClick={triggerSeed}>
                          <Play size={12} /> Seed Graph-RAG Data
                        </button>
                      </div>
                    )}
                    
                    {dbStatus === 'connected' && stats && stats.documents > 0 && (
                      <button className="btn" style={{ width: '100%', marginTop: '6px', fontSize: '0.8rem', padding: '6px 12px' }} onClick={triggerSeed}>
                        <RefreshCw size={12} /> Clear & Re-seed Database
                      </button>
                    )}

                    {dbStatus === 'unconfigured' && (
                      <div style={{ marginTop: '8px', padding: '10px', borderRadius: '4px', backgroundColor: 'hsl(var(--clr-primary) / 0.05)', border: '1px solid hsl(var(--clr-primary) / 0.15)' }}>
                        <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', lineHeight: '1.4' }}>
                          💡 <strong>No env variables set.</strong> Sign up for a free instance at <a href="https://console.cognodb.com/signup" target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--clr-cyan))', textDecoration: 'underline' }}>console.cognodb.com</a> and enter the credentials here.
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* 2. Stats Dashboard Grid */}
            <div className="glass-panel">
              <div className="panel-header">
                <span>Graph Analytics</span>
                <Layers size={14} className="text-slate-500" />
              </div>
              
              <div className="stats-grid">
                <div className="stat-card">
                  <span className="stat-val" style={{ color: 'hsl(var(--clr-emerald))' }}>
                    {statsLoading ? '...' : (stats ? stats.documents : 0)}
                  </span>
                  <span className="stat-label">Documents</span>
                </div>
                <div className="stat-card">
                  <span className="stat-val" style={{ color: 'hsl(var(--clr-primary))' }}>
                    {statsLoading ? '...' : (stats ? stats.entities : 0)}
                  </span>
                  <span className="stat-label">Entities</span>
                </div>
                <div className="stat-card">
                  <span className="stat-val" style={{ color: 'hsl(var(--clr-amber))' }}>
                    {statsLoading ? '...' : (stats ? stats.concepts : 0)}
                  </span>
                  <span className="stat-label">Concepts</span>
                </div>
                <div className="stat-card">
                  <span className="stat-val" style={{ color: 'hsl(var(--clr-cyan))' }}>
                    {statsLoading ? '...' : (stats ? stats.relationships : 0)}
                  </span>
                  <span className="stat-label">Relations</span>
                </div>
              </div>
            </div>

            {/* Cypher Sandbox Card */}
            <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div className="panel-header">
                <span>Cypher Sandbox</span>
                <Code size={14} className="text-cyan-400" />
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <textarea
                  value={sandboxQuery}
                  onChange={(e) => setSandboxQuery(e.target.value)}
                  className="input-field"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', minHeight: '80px', resize: 'vertical' }}
                  placeholder="Enter Cypher query..."
                />
                
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button 
                    className="btn btn-primary" 
                    style={{ fontSize: '0.75rem', padding: '6px 12px', flex: 1, backgroundColor: 'hsl(var(--clr-cyan))', boxShadow: 'var(--glow-cyan)' }} 
                    onClick={runSandboxQuery}
                    disabled={sandboxLoading || dbStatus !== 'connected'}
                  >
                    {sandboxLoading ? 'Running...' : 'Run Query'}
                  </button>
                  
                  {sandboxGraph && (
                    <button 
                      className="btn" 
                      style={{ fontSize: '0.75rem', padding: '6px 12px', borderColor: 'hsl(var(--clr-emerald) / 0.5)', color: 'hsl(var(--clr-emerald))' }}
                      onClick={() => {
                        setGraphData(sandboxGraph);
                        setActiveNodeId(null);
                        setMatchedEntities([]);
                      }}
                    >
                      Render Graph
                    </button>
                  )}
                </div>

                {/* Quick Templates */}
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '2px' }}>
                  <button 
                    className="btn" 
                    style={{ fontSize: '0.65rem', padding: '3px 6px' }}
                    onClick={() => setSandboxQuery('MATCH (n) RETURN n LIMIT 10')}
                  >
                    List Nodes
                  </button>
                  <button 
                    className="btn" 
                    style={{ fontSize: '0.65rem', padding: '3px 6px' }}
                    onClick={() => setSandboxQuery('MATCH (n)-[r]->(m) RETURN n, r, m LIMIT 15')}
                  >
                    List Links
                  </button>
                  <button 
                    className="btn" 
                    style={{ fontSize: '0.65rem', padding: '3px 6px' }}
                    onClick={() => setSandboxQuery('MATCH (d:Document)-[:MENTIONS]->(e:Entity) RETURN d, e LIMIT 10')}
                  >
                    Mentions
                  </button>
                </div>

                {sandboxError && (
                  <pre style={{ 
                    fontSize: '0.7rem', 
                    color: 'hsl(var(--clr-rose))', 
                    backgroundColor: 'hsl(var(--clr-rose) / 0.1)', 
                    padding: '8px', 
                    borderRadius: '4px', 
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'var(--font-mono)',
                    border: '1px solid hsl(var(--clr-rose) / 0.2)'
                  }}>
                    {sandboxError}
                  </pre>
                )}

                {sandboxResult && (
                  <div>
                    <div style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', marginBottom: '2px', fontFamily: 'var(--font-mono)' }}>RESULTS ({sandboxResult.length} rows):</div>
                    <pre style={{ 
                      fontSize: '0.68rem', 
                      color: 'hsl(var(--text-secondary))', 
                      backgroundColor: 'hsl(var(--bg-base))', 
                      padding: '8px', 
                      borderRadius: '4px', 
                      maxHeight: '120px', 
                      overflow: 'auto',
                      whiteSpace: 'pre-wrap',
                      fontFamily: 'var(--font-mono)',
                      border: '1px solid hsl(var(--border-color))'
                    }}>
                      {JSON.stringify(sandboxResult, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>

            {/* 3. AI Graph-RAG Chat Interface */}
            <div className="glass-panel" style={{ flex: 1, minHeight: '300px', display: 'flex', flexDirection: 'column' }}>
              <div className="panel-header">
                <span>RAG Chat & Cypher Router</span>
                <Sparkles size={14} className="text-violet-400" />
              </div>
              
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <ChatInterface 
                  onSearch={handleChatSearch} 
                  customCredentials={credentials}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Draggable Resize Divider */}
        <div 
          className={`resize-divider ${isResizing ? 'resizing' : ''}`}
          onMouseDown={startResizing}
        />

        {/* Right Dynamic Canvas Area */}
        <section className="canvas-area">
          <GraphVisualizer
            nodes={graphData.nodes}
            links={graphData.links}
            activeNodeId={activeNodeId}
            onNodeClick={handleNodeClick}
            matchedEntities={matchedEntities}
          />

          {/* Floating UI: Graph Legend Overlay */}
          <div className="glass-panel" style={{
            position: 'absolute',
            bottom: '24px',
            left: '24px',
            backgroundColor: 'hsl(var(--bg-surface) / 0.85)',
            backdropFilter: 'blur(8px)',
            maxWidth: '260px',
            padding: '12px'
          }}>
            <h4 style={{ fontSize: '0.8rem', fontWeight: '700', marginBottom: '8px', color: 'hsl(var(--text-primary))', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Visual Legend
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'hsl(var(--clr-emerald))', display: 'inline-block' }} />
                <span>Document (Paper/Source)</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'hsl(var(--clr-primary))', display: 'inline-block' }} />
                <span>Entity (Model/Term/Person)</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'hsl(var(--clr-amber))', display: 'inline-block' }} />
                <span>Concept (Macro Category)</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'hsl(var(--clr-cyan))', display: 'inline-block', boxShadow: 'var(--glow-cyan)' }} />
                <span>Search Matched / Path Node</span>
              </div>
              
              <div style={{ borderTop: '1px solid hsl(var(--border-color))', marginTop: '6px', paddingTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '14px', height: '1px', borderTop: '2px solid hsl(var(--border-color))', display: 'inline-block' }} />
                  <span>MENTIONS / RELATED_TO link</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '14px', height: '1px', borderTop: '2px dashed hsl(var(--border-color))', display: 'inline-block' }} />
                  <span>IS_A (Concept Category) link</span>
                </div>
              </div>
            </div>
          </div>

          {/* Floating UI: Node Detail Drawer */}
          {selectedNode && (
            <div className="glass-panel" style={{
              position: 'absolute',
              top: '24px',
              right: '24px',
              width: '360px',
              maxHeight: 'calc(100% - 48px)',
              overflowY: 'auto',
              backgroundColor: 'hsl(var(--bg-surface) / 0.95)',
              backdropFilter: 'blur(12px)',
              boxShadow: 'var(--shadow-lg)',
              borderColor: 'hsl(var(--border-color))',
              zIndex: 30,
              display: 'flex',
              flexDirection: 'column',
              padding: '20px'
            }}>
              {/* Drawer Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifySpace: 'space-between', justifyContent: 'space-between', marginBottom: '16px', borderBottom: '1px solid hsl(var(--border-color))', paddingBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className={`badge ${
                    selectedNode.type === 'Document' ? 'badge-doc' : (selectedNode.type === 'Concept' ? 'badge-concept' : 'badge-entity')
                  }`}>
                    {selectedNode.type}
                  </span>
                </div>
                <button 
                  className="btn" 
                  style={{ padding: '4px', border: 'none', background: 'transparent' }} 
                  onClick={() => setSelectedNode(null)}
                >
                  <X size={16} className="text-slate-400 hover:text-slate-200" />
                </button>
              </div>

              {/* Drawer Body */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: '700', color: 'hsl(var(--text-primary))', lineHeight: '1.3' }}>
                  {selectedNode.label}
                </h3>

                {selectedNode.properties.author && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>Author / Source</span>
                    <span style={{ fontSize: '0.85rem', color: 'hsl(var(--text-secondary))' }}>{selectedNode.properties.author}</span>
                  </div>
                )}

                {selectedNode.properties.url && (
                  <div>
                    <a 
                      href={selectedNode.properties.url} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="btn" 
                      style={{ fontSize: '0.75rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      View Source Paper <ExternalLink size={12} />
                    </a>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>
                    {selectedNode.type === 'Document' ? 'Document Content' : 'Description / Definition'}
                  </span>
                  <p style={{ 
                    fontSize: '0.85rem', 
                    color: 'hsl(var(--text-secondary))', 
                    lineHeight: '1.5',
                    backgroundColor: 'hsl(var(--bg-base) / 0.5)',
                    padding: '10px',
                    borderRadius: '6px',
                    border: '1px solid hsl(var(--border-color))'
                  }}>
                    {selectedNode.properties.content || selectedNode.properties.description || selectedNode.properties.definition || 'No description available.'}
                  </p>
                </div>

                {/* Show downstream or connection summary */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                  <span style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>Graph Neighbors</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {graphData.links
                      .filter(l => l.source === selectedNode.id || l.target === selectedNode.id)
                      .map((l, idx) => {
                        const isSource = l.source === selectedNode.id;
                        const neighborId = isSource ? l.target : l.source;
                        const neighbor = graphData.nodes.find(n => n.id === neighborId);
                        
                        if (!neighbor) return null;

                        return (
                          <div key={idx} style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'space-between',
                            padding: '6px 8px',
                            backgroundColor: 'hsl(var(--bg-panel))',
                            borderRadius: '4px',
                            border: '1px solid hsl(var(--border-color))',
                            fontSize: '0.8rem'
                          }}>
                            <span style={{ color: 'hsl(var(--text-secondary))' }}>
                              {isSource ? 'Connected to' : 'Connected from'} <strong>{neighbor.label}</strong>
                            </span>
                            <span style={{ fontSize: '0.65rem', fontFamily: 'var(--font-mono)', padding: '2px 6px', backgroundColor: 'hsl(var(--bg-base))', borderRadius: '3px', color: 'hsl(var(--clr-cyan))' }}>
                              {l.type}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                </div>

              </div>
            </div>
          )}
        </section>

      </main>
    </div>
  );
}
