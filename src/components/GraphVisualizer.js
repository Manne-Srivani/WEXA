'use client';

import React, { useEffect, useRef, useState } from 'react';
import { FileText, Compass, Server, Info, Maximize2, Minimize2 } from 'lucide-react';

export default function GraphVisualizer({ 
  nodes: inputNodes = [], 
  links: inputLinks = [], 
  activeNodeId = null, 
  onNodeClick = null,
  matchedEntities = []
}) {
  const svgRef = useRef(null);
  const containerRef = useRef(null);
  
  const [nodes, setNodes] = useState([]);
  const [links, setLinks] = useState([]);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [hoveredNode, setHoveredNode] = useState(null);
  const [hoveredLink, setHoveredLink] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  // Refs for tracking simulation states across renders
  const simNodesRef = useRef([]);
  const simLinksRef = useRef([]);
  const dragNodeRef = useRef(null);
  const simLoopRef = useRef(null);
  const alphaRef = useRef(1.0); // Cooling factor

  // Handle container resizing
  useEffect(() => {
    if (!containerRef.current) return;
    const updateDimensions = () => {
      setDimensions({
        width: containerRef.current.clientWidth || 800,
        height: containerRef.current.clientHeight || 500
      });
    };
    
    updateDimensions();
    window.addEventListener('resize', updateDimensions);
    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

  // Sync state and run layout simulation when inputs change
  useEffect(() => {
    if (inputNodes.length === 0) {
      setNodes([]);
      setLinks([]);
      return;
    }

    const width = dimensions.width;
    const height = dimensions.height;
    const centerX = width / 2;
    const centerY = height / 2;

    // Build or update simulation nodes, preserving coordinates if node already existed
    const existingNodes = new Map(simNodesRef.current.map(n => [n.id, n]));
    
    const newSimNodes = inputNodes.map((node) => {
      const existing = existingNodes.get(node.id);
      return {
        ...node,
        x: existing ? existing.x : centerX + (Math.random() - 0.5) * 200,
        y: existing ? existing.y : centerY + (Math.random() - 0.5) * 200,
        vx: existing ? existing.vx : 0,
        vy: existing ? existing.vy : 0
      };
    });

    // Resolve link targets to node objects
    const newSimLinks = inputLinks.map((link) => {
      return {
        ...link,
        sourceId: typeof link.source === 'object' ? link.source.id : link.source,
        targetId: typeof link.target === 'object' ? link.target.id : link.target
      };
    });

    simNodesRef.current = newSimNodes;
    simLinksRef.current = newSimLinks;
    alphaRef.current = 1.0; // Reset heating

    // Start simulation loop if not running
    if (!simLoopRef.current) {
      const step = () => {
        const nodesList = simNodesRef.current;
        const linksList = simLinksRef.current;
        const alpha = alphaRef.current;

        if (alpha < 0.005) {
          simLoopRef.current = null;
          return; // Cool down complete
        }

        const kRepel = 4500 * alpha;   // Much stronger repulsion force
        const kAttract = 0.04 * alpha;  // Slightly gentler spring attraction
        const kCenter = 0.005 * alpha;  // Weaker center gravity (prevents squishing)
        const restLength = 150;         // Longer rest length to push nodes apart
        const damping = 0.85;

        // 1. Repulsion between all nodes
        for (let i = 0; i < nodesList.length; i++) {
          const u = nodesList[i];
          for (let j = i + 1; j < nodesList.length; j++) {
            const v = nodesList[j];
            const dx = v.x - u.x;
            const dy = v.y - u.y;
            const distSq = dx * dx + dy * dy;
            const dist = Math.sqrt(distSq) || 1;
            
            if (dist < 500) {
              const force = kRepel / (dist + 20);
              const fx = force * (dx / dist);
              const fy = force * (dy / dist);
              
              if (u !== dragNodeRef.current) {
                u.vx -= fx;
                u.vy -= fy;
              }
              if (v !== dragNodeRef.current) {
                v.vx += fx;
                v.vy += fy;
              }
            }
          }
        }

        // 2. Attraction along links
        for (const link of linksList) {
          const u = nodesList.find(n => n.id === link.sourceId);
          const v = nodesList.find(n => n.id === link.targetId);
          if (!u || !v) continue;

          const dx = v.x - u.x;
          const dy = v.y - u.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = kAttract * (dist - restLength);
          
          const fx = force * (dx / dist);
          const fy = force * (dy / dist);

          if (u !== dragNodeRef.current) {
            u.vx += fx;
            u.vy += fy;
          }
          if (v !== dragNodeRef.current) {
            v.vx -= fx;
            v.vy -= fy;
          }
        }

        // 3. Gravity center force
        const cx = width / 2;
        const cy = height / 2;
        for (const u of nodesList) {
          if (u === dragNodeRef.current) continue;
          u.vx += kCenter * (cx - u.x);
          u.vy += kCenter * (cy - u.y);
        }

        // 4. Update coordinates & apply damping
        for (const u of nodesList) {
          if (u === dragNodeRef.current) continue;
          u.x += u.vx;
          u.y += u.vy;
          u.vx *= damping;
          u.vy *= damping;
        }

        // Cool down
        alphaRef.current *= 0.98;

        // Force react state updates
        setNodes([...nodesList]);
        setLinks([...linksList]);

        simLoopRef.current = requestAnimationFrame(step);
      };

      simLoopRef.current = requestAnimationFrame(step);
    }

    return () => {
      if (simLoopRef.current) {
        cancelAnimationFrame(simLoopRef.current);
        simLoopRef.current = null;
      }
    };
  }, [inputNodes, inputLinks, dimensions]);

  // Heat the system when node is interacted with
  const wakeSimulation = () => {
    alphaRef.current = 1.0;
    if (!simLoopRef.current) {
      // Re-trigger simulation loop
      const step = () => {
        const nodesList = simNodesRef.current;
        const linksList = simLinksRef.current;
        const alpha = alphaRef.current;

        if (alpha < 0.005) {
          simLoopRef.current = null;
          return;
        }

        const kRepel = 4500 * alpha;
        const kAttract = 0.04 * alpha;
        const kCenter = 0.005 * alpha;
        const restLength = 150;
        const damping = 0.85;

        for (let i = 0; i < nodesList.length; i++) {
          const u = nodesList[i];
          for (let j = i + 1; j < nodesList.length; j++) {
            const v = nodesList[j];
            const dx = v.x - u.x;
            const dy = v.y - u.y;
            const distSq = dx * dx + dy * dy;
            const dist = Math.sqrt(distSq) || 1;
            if (dist < 500) {
              const force = kRepel / (dist + 20);
              const fx = force * (dx / dist);
              const fy = force * (dy / dist);
              if (u !== dragNodeRef.current) { u.vx -= fx; u.vy -= fy; }
              if (v !== dragNodeRef.current) { v.vx += fx; v.vy += fy; }
            }
          }
        }

        for (const link of linksList) {
          const u = nodesList.find(n => n.id === link.sourceId);
          const v = nodesList.find(n => n.id === link.targetId);
          if (!u || !v) continue;
          const dx = v.x - u.x;
          const dy = v.y - u.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = kAttract * (dist - restLength);
          const fx = force * (dx / dist);
          const fy = force * (dy / dist);
          if (u !== dragNodeRef.current) { u.vx += fx; u.vy += fy; }
          if (v !== dragNodeRef.current) { v.vx -= fx; v.vy -= fy; }
        }

        const cx = dimensions.width / 2;
        const cy = dimensions.height / 2;
        for (const u of nodesList) {
          if (u === dragNodeRef.current) continue;
          u.vx += kCenter * (cx - u.x);
          u.vy += kCenter * (cy - u.y);
        }

        for (const u of nodesList) {
          if (u === dragNodeRef.current) continue;
          u.x += u.vx;
          u.y += u.vy;
          u.vx *= damping;
          u.vy *= damping;
        }

        alphaRef.current *= 0.98;
        setNodes([...nodesList]);
        setLinks([...linksList]);
        simLoopRef.current = requestAnimationFrame(step);
      };
      simLoopRef.current = requestAnimationFrame(step);
    }
  };

  // Node Drag Handlers
  const handleNodeMouseDown = (e, node) => {
    e.stopPropagation();
    dragNodeRef.current = node;
    node.vx = 0;
    node.vy = 0;
    wakeSimulation();
  };

  const handleMouseMove = (e) => {
    // 1. Handle Node Dragging
    if (dragNodeRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      // Translate raw client mouse coordinates through pan and zoom back to world coordinates
      const clientX = e.clientX - rect.left;
      const clientY = e.clientY - rect.top;
      
      const worldX = (clientX - pan.x) / zoom;
      const worldY = (clientY - pan.y) / zoom;

      dragNodeRef.current.x = worldX;
      dragNodeRef.current.y = worldY;
      
      wakeSimulation();
      return;
    }

    // 2. Handle Canvas Panning
    if (isPanning) {
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      setPan({ x: pan.x + dx, y: pan.y + dy });
      setPanStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseUp = () => {
    dragNodeRef.current = null;
    setIsPanning(false);
  };

  // Canvas zoom
  const handleWheel = (e) => {
    e.preventDefault();
    const zoomFactor = 1.1;
    let newZoom = zoom;
    if (e.deltaY < 0) {
      newZoom = Math.min(zoom * zoomFactor, 3);
    } else {
      newZoom = Math.max(zoom / zoomFactor, 0.4);
    }
    setZoom(newZoom);
  };

  // Reset zoom & pan to fits
  const resetView = () => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
    wakeSimulation();
  };

  // Helper for node coloring
  const getNodeColor = (node) => {
    const isMatched = matchedEntities.includes(node.id) || node.id === activeNodeId;
    if (isMatched) return 'hsl(var(--clr-cyan))';

    switch (node.type) {
      case 'Document': return 'hsl(var(--clr-emerald))';
      case 'Concept': return 'hsl(var(--clr-amber))';
      case 'Entity':
      default:
        return 'hsl(var(--clr-primary))';
    }
  };

  const getNodeIcon = (type) => {
    switch (type) {
      case 'Document': return <FileText size={14} className="text-emerald-400" />;
      case 'Concept': return <Info size={14} className="text-amber-400" />;
      case 'Entity':
      default:
        return <Compass size={14} className="text-indigo-400" />;
    }
  };

  const getLinkColor = (link) => {
    // If it links from or to a highlighted node, glow it
    const sourceActive = link.sourceId === activeNodeId || matchedEntities.includes(link.sourceId);
    const targetActive = link.targetId === activeNodeId || matchedEntities.includes(link.targetId);
    
    if (sourceActive && targetActive) {
      return 'hsl(var(--clr-cyan) / 0.7)';
    }
    
    return 'hsl(var(--border-color))';
  };

  return (
    <div ref={containerRef} className="canvas-area" style={{ height: '100%' }}>
      {/* Zoom / Reset Controls */}
      <div className="canvas-overlay">
        <button className="btn" style={{ padding: '8px' }} onClick={resetView} title="Reset View">
          <Maximize2 size={16} />
        </button>
      </div>

      {nodes.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-full text-center p-8 gap-4" style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
          <Server size={48} className="text-slate-600 animate-pulse" />
          <p className="text-slate-400">Knowledge Graph is empty. Add connection credentials and seed the database to get started!</p>
        </div>
      ) : (
        <svg
          ref={svgRef}
          width="100%"
          height="100%"
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          onMouseDown={(e) => {
            setIsPanning(true);
            setPanStart({ x: e.clientX, y: e.clientY });
          }}
          style={{ cursor: isPanning ? 'grabbing' : 'grab' }}
        >
          {/* Relationships / Links */}
          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {links.map((link, idx) => {
              const u = nodes.find(n => n.id === link.sourceId);
              const v = nodes.find(n => n.id === link.targetId);
              if (!u || !v) return null;

              const isHighlighted = (link.sourceId === activeNodeId || matchedEntities.includes(link.sourceId)) &&
                                    (link.targetId === activeNodeId || matchedEntities.includes(link.targetId));

              // Midpoint for relationship text label
              const midX = (u.x + v.x) / 2;
              const midY = (u.y + v.y) / 2;

              return (
                <g key={`link-${idx}`} 
                   onMouseEnter={(e) => {
                     setHoveredLink(link);
                     setTooltipPos({ x: e.clientX, y: e.clientY });
                   }}
                   onMouseLeave={() => setHoveredLink(null)}
                   style={{ cursor: 'pointer' }}
                >
                  {/* Invisible thicker line for easier hovering */}
                  <line
                    x1={u.x}
                    y1={u.y}
                    x2={v.x}
                    y2={v.y}
                    stroke="transparent"
                    strokeWidth={12}
                  />
                  <line
                    x1={u.x}
                    y1={u.y}
                    x2={v.x}
                    y2={v.y}
                    stroke={getLinkColor(link)}
                    strokeWidth={isHighlighted ? 3 : 1.5}
                    strokeDasharray={link.type === 'IS_A' ? '4,4' : undefined}
                    transition="stroke 0.25s"
                  />
                  {/* Label background and text */}
                  {link.type && (
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={-30}
                        y={-7}
                        width={60}
                        height={14}
                        fill="hsl(var(--bg-base))"
                        stroke="hsl(var(--border-color))"
                        strokeWidth={0.5}
                        rx={3}
                      />
                      <text
                        fill={isHighlighted ? 'hsl(var(--clr-cyan))' : 'hsl(var(--text-muted))'}
                        fontSize="7px"
                        fontFamily="var(--font-mono)"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontWeight="600"
                      >
                        {link.type}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Nodes */}
            {nodes.map((node) => {
              const isMatched = matchedEntities.includes(node.id) || node.id === activeNodeId;
              const isDoc = node.type === 'Document';
              const radius = isDoc ? 22 : (node.type === 'Concept' ? 18 : 16);

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onNodeClick) onNodeClick(node);
                  }}
                  onMouseEnter={(e) => {
                    setHoveredNode(node);
                    setTooltipPos({ x: e.clientX, y: e.clientY });
                  }}
                  onMouseLeave={() => setHoveredNode(null)}
                  style={{ cursor: 'pointer' }}
                >
                  {/* Dynamic Glow Shadow Ring */}
                  {isMatched && (
                    <circle
                      r={radius + 8}
                      fill="transparent"
                      stroke="hsl(var(--clr-cyan))"
                      strokeWidth={2}
                      strokeDasharray="4,4"
                      className="animate-spin"
                      style={{ animationDuration: '8s' }}
                      opacity={0.7}
                    />
                  )}
                  {/* Base Circle */}
                  <circle
                    r={radius}
                    fill="hsl(var(--bg-panel))"
                    stroke={getNodeColor(node)}
                    strokeWidth={isMatched ? 3 : 1.5}
                    style={{ transition: 'stroke 0.25s, stroke-width 0.25s' }}
                  />
                  {/* Hover Outer highlight Ring */}
                  <circle
                    r={radius + 4}
                    fill="transparent"
                    stroke={getNodeColor(node)}
                    strokeWidth={1.5}
                    opacity={0}
                    className="hover-ring"
                    style={{ transition: 'opacity 0.2s' }}
                  />

                  {/* Node Title / Label beneath circle */}
                  <text
                    y={radius + 16}
                    textAnchor="middle"
                    fill={isMatched ? 'hsl(var(--text-primary))' : 'hsl(var(--text-secondary))'}
                    fontSize="9.5px"
                    fontWeight={isMatched ? '700' : '500'}
                    style={{ pointerEvents: 'none' }}
                  >
                    {node.label.length > 18 ? node.label.substring(0, 15) + '...' : node.label}
                  </text>
                  
                  {/* Icon label abbreviation inside node */}
                  <text
                    y={3}
                    textAnchor="middle"
                    fill={getNodeColor(node)}
                    fontSize="8px"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                    style={{ pointerEvents: 'none' }}
                  >
                    {isDoc ? 'DOC' : (node.type === 'Concept' ? 'CON' : 'ENT')}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      )}

      {/* Styled Node/Link HTML Tooltip */}
      {hoveredNode && (
        <div 
          className="glass-panel"
          style={{
            position: 'fixed',
            left: `${hoveredNode.type === 'Document' ? tooltipPos.x - 170 : tooltipPos.x + 15}px`,
            top: `${tooltipPos.y - 120}px`,
            width: '280px',
            pointerEvents: 'none',
            zIndex: 100,
            boxShadow: 'var(--shadow-lg)',
            borderColor: getNodeColor(hoveredNode),
            backgroundColor: 'hsl(var(--bg-surface) / 0.95)',
            padding: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            {getNodeIcon(hoveredNode.type)}
            <span className="badge" style={{ 
              backgroundColor: `${getNodeColor(hoveredNode)}1F`,
              color: getNodeColor(hoveredNode),
              border: `1px solid ${getNodeColor(hoveredNode)}3D`
            }}>
              {hoveredNode.type} {hoveredNode.properties.type ? `(${hoveredNode.properties.type})` : ''}
            </span>
          </div>
          <h4 style={{ fontSize: '0.9rem', fontWeight: '700', marginBottom: '4px', color: 'hsl(var(--text-primary))' }}>
            {hoveredNode.label}
          </h4>
          <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-secondary))', lineHeight: '1.4' }}>
            {hoveredNode.type === 'Document' 
              ? (hoveredNode.properties.content?.substring(0, 110) + '...')
              : (hoveredNode.properties.description || hoveredNode.properties.definition || 'No details provided.')
            }
          </p>
          {hoveredNode.properties.author && (
            <div style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
              BY: {hoveredNode.properties.author}
            </div>
          )}
        </div>
      )}

      {hoveredLink && (
        <div 
          className="glass-panel"
          style={{
            position: 'fixed',
            left: `${tooltipPos.x + 15}px`,
            top: `${tooltipPos.y - 80}px`,
            width: '220px',
            pointerEvents: 'none',
            zIndex: 100,
            boxShadow: 'var(--shadow-lg)',
            backgroundColor: 'hsl(var(--bg-surface) / 0.95)',
            padding: '8px 12px'
          }}
        >
          <div style={{ fontSize: '0.7rem', color: 'hsl(var(--text-muted))', fontFamily: 'var(--font-mono)', textTransform: 'uppercase' }}>
            Relationship: {hoveredLink.type}
          </div>
          <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'hsl(var(--text-primary))', margin: '4px 0' }}>
            {hoveredLink.sourceId} → {hoveredLink.targetId}
          </div>
          {hoveredLink.properties.context && (
            <p style={{ fontSize: '0.75rem', color: 'hsl(var(--text-secondary))', lineHeight: '1.3' }}>
              "{hoveredLink.properties.context}"
            </p>
          )}
          {hoveredLink.properties.weight && (
            <div style={{ fontSize: '0.7rem', color: 'hsl(var(--clr-cyan))', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
              WEIGHT: {hoveredLink.properties.weight}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
