'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { MemorySnapshot } from '@/lib/types';

interface MemoryArchitectureViewProps {
  memory: MemorySnapshot;
  onNullifySlot?: (varName: string) => void;
}

interface ArrowPath {
  id: string;
  d: string;
  targetAddress: string;
  kind: 'heap' | 'scp';
}

export function MemoryArchitectureView({
  memory,
  onNullifySlot,
}: MemoryArchitectureViewProps) {
  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);
  const [arrows, setArrows] = useState<ArrowPath[]>([]);
  const stageRef = useRef<HTMLDivElement | null>(null);

  function toggleAddress(addr?: string) {
    if (!addr) return;
    setSelectedAddress((prev) => (prev === addr ? null : addr));
  }

  useLayoutEffect(() => {
    const computeArrows = () => {
      const container = stageRef.current;
      if (!container) return;
      const rootRect = container.getBoundingClientRect();
      const sources = container.querySelectorAll<HTMLElement>('[data-port-from]');
      const nextArrows: ArrowPath[] = [];

      sources.forEach((srcEl, idx) => {
        const targetAddr = srcEl.dataset.portFrom;
        if (!targetAddr) return;
        const targetEl = container.querySelector<HTMLElement>(
          `[data-port-to="${CSS.escape(targetAddr)}"]`
        );
        if (!targetEl) return;

        const srcRect = srcEl.getBoundingClientRect();
        const dstRect = targetEl.getBoundingClientRect();
        const x1 = srcRect.left + srcRect.width / 2 - rootRect.left;
        const y1 = srcRect.top + srcRect.height / 2 - rootRect.top;
        const x2 = dstRect.left + dstRect.width / 2 - rootRect.left;
        const y2 = dstRect.top + dstRect.height / 2 - rootRect.top;

        const dx = Math.max(40, Math.abs(x2 - x1) * 0.55);
        const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(
          1
        )}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;

        nextArrows.push({
          id: `${targetAddr}-${idx}`,
          d,
          targetAddress: targetAddr,
          kind: targetAddr.startsWith('SCP') || targetAddr.startsWith('0xSCP') ? 'scp' : 'heap',
        });
      });

      setArrows(nextArrows);
    };

    computeArrows();
    const raf = requestAnimationFrame(computeArrows);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      observer = new ResizeObserver(() => computeArrows());
      observer.observe(stageRef.current);
    }
    window.addEventListener('resize', computeArrows);
    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener('resize', computeArrows);
    };
  }, [memory, selectedAddress]);

  const activeFrame =
    memory.stackFrames[memory.stackFrames.length - 1]?.functionName || 'main()';

  return (
    <div className="memory-stage-wrapper">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.45rem',
          marginBottom: '0.55rem',
        }}
      >
        <span className="helper-hint">
          {selectedAddress ? (
            <button
              type="button"
              className="example-chip example-chip--selected"
              style={{ minHeight: '30px' }}
              onClick={() => setSelectedAddress(null)}
            >
              Tracing {selectedAddress} (Tap to clear)
            </button>
          ) : (
            'Tap any Stack slot, SCP literal, or Heap block to highlight pointers'
          )}
        </span>

        {memory.staticArea.length > 0 && (
          <div className="status-pills" aria-label="Static and PC">
            <span className="status-pill">PC: Line {memory.pcLine + 1}</span>
            {memory.staticArea.map((st) => (
              <span key={st.name} className="status-pill">
                {st.name}: {st.value}
              </span>
            ))}
          </div>
        )}
      </div>

      <div ref={stageRef} className="memory-stage-container">
        {/* Animated SVG Bezier Pointer Arrows */}
        <svg className="memory-arrows-svg" aria-hidden="true">
          <defs>
            <marker
              id="arrow-heap"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#f59e0b" />
            </marker>
            <marker
              id="arrow-scp"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#10b981" />
            </marker>
            <marker
              id="arrow-active"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#38bdf8" />
            </marker>
          </defs>
          {arrows.map((arrow) => {
            const isHighlighted = selectedAddress === arrow.targetAddress;
            return (
              <path
                key={arrow.id}
                d={arrow.d}
                className={`memory-arrow-path ${
                  isHighlighted
                    ? 'memory-arrow-path--active'
                    : arrow.kind === 'scp'
                      ? 'memory-arrow-path--scp'
                      : 'memory-arrow-path--heap'
                }`}
                markerEnd={
                  isHighlighted
                    ? 'url(#arrow-active)'
                    : arrow.kind === 'scp'
                      ? 'url(#arrow-scp)'
                      : 'url(#arrow-heap)'
                }
              />
            );
          })}
        </svg>

        {/* Column 1: STACK MEMORY */}
        <section className="mem-panel mem-panel--stack" aria-label="STACK MEMORY">
          <div className="mem-panel-header">
            <span className="mem-panel-title mem-panel-title--stack">
              STACK MEMORY
            </span>
            <span className="mem-panel-sub">{activeFrame} frame</span>
          </div>

          <div className="mem-stack-list">
            {memory.stackFrames.length === 0 ? (
              <div className="helper-hint">No active stack frames.</div>
            ) : (
              [...memory.stackFrames].reverse().map((frame) => (
                <div key={frame.id} className="mem-frame-group">
                  {memory.stackFrames.length > 1 && (
                    <div className="mem-frame-badge">
                      {frame.functionName} ({frame.status})
                    </div>
                  )}
                  {frame.slots.length === 0 ? (
                    <div className="helper-hint" style={{ fontSize: '0.78rem' }}>
                      Frame initialized (no local variables yet)
                    </div>
                  ) : (
                    frame.slots.map((slot) => {
                      const isLinked =
                        selectedAddress !== null &&
                        slot.targetAddress === selectedAddress;
                      return (
                        <div
                          key={`${frame.id}-${slot.name}`}
                          className={`mem-stack-card ${
                            isLinked ? 'mem-card--linked' : ''
                          }`}
                        >
                          <button
                            type="button"
                            className="mem-stack-card-btn"
                            onClick={() => toggleAddress(slot.targetAddress)}
                          >
                            <div className="mem-stack-var-row">
                              <strong className="mem-var-name">{slot.name}</strong>
                              <span
                                className={`mem-addr-pill ${
                                  slot.targetAddress?.startsWith('SCP') ||
                                  slot.targetAddress?.startsWith('0xSCP')
                                    ? 'mem-addr-pill--scp'
                                    : slot.targetAddress
                                      ? 'mem-addr-pill--heap'
                                      : ''
                                }`}
                              >
                                {slot.value}
                              </span>
                            </div>
                            <div className="mem-var-type">
                              {slot.typeLabel ||
                                (slot.type === 'reference' ? 'object ref' : 'primitive')}
                            </div>
                          </button>

                          {onNullifySlot &&
                            frame.status === 'active' &&
                            slot.type === 'reference' && (
                              <button
                                type="button"
                                className="mem-null-btn"
                                title={`Set ${slot.name} = null`}
                                onClick={() => onNullifySlot(slot.name)}
                              >
                                null
                              </button>
                            )}

                          {slot.targetAddress && (
                            <span
                              className={`mem-port mem-port--right ${
                                slot.targetAddress.startsWith('SCP') ||
                                slot.targetAddress.startsWith('0xSCP')
                                  ? 'mem-port--scp'
                                  : 'mem-port--heap'
                              }`}
                              data-port-from={slot.targetAddress}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Column 2: HEAP MEMORY (Objects & Pool) */}
        <section className="mem-panel mem-panel--heap" aria-label="HEAP MEMORY">
          <div className="mem-panel-header">
            <span className="mem-panel-title mem-panel-title--heap">
              HEAP MEMORY
            </span>
            <span className="mem-panel-sub">Objects &amp; Pool</span>
          </div>

          {/* Nested Box 1: String Constant Pool (SCP) */}
          <div className="mem-subzone mem-subzone--scp">
            <div className="mem-panel-header" style={{ marginBottom: '0.45rem' }}>
              <span className="mem-subzone-title mem-subzone-title--scp">
                String Constant Pool (SCP)
              </span>
              <span className="mem-panel-sub">Unique literals</span>
            </div>

            {memory.scpEntries.length === 0 ? (
              <div className="helper-hint" style={{ fontSize: '0.78rem' }}>
                No pooled string literals yet.
              </div>
            ) : (
              <div className="mem-objects-list">
                {memory.scpEntries.map((entry) => {
                  const isLinked = selectedAddress === entry.address;
                  return (
                    <button
                      key={entry.address}
                      type="button"
                      className={`mem-object-card mem-object-card--scp ${
                        isLinked ? 'mem-card--linked' : ''
                      }`}
                      onClick={() => toggleAddress(entry.address)}
                    >
                      <span
                        className="mem-port mem-port--left mem-port--scp"
                        data-port-to={entry.address}
                        aria-hidden="true"
                      />
                      <div className="mem-obj-addr mem-obj-addr--scp">
                        {entry.address}
                      </div>
                      <div className="mem-obj-val">{entry.literalValue}</div>
                      <div className="mem-obj-meta">
                        Pooled String • {entry.refCount} ref(s)
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Nested Box 2: General Heap Objects */}
          <div className="mem-subzone mem-subzone--general">
            <div className="mem-panel-header" style={{ marginBottom: '0.45rem' }}>
              <span className="mem-subzone-title mem-subzone-title--heap">
                General Heap Objects
              </span>
              <span className="mem-panel-sub">Created via new / runtime +</span>
            </div>

            {memory.heapObjects.length === 0 ? (
              <div className="helper-hint" style={{ fontSize: '0.78rem' }}>
                No Heap objects allocated yet.
              </div>
            ) : (
              <div className="mem-objects-list">
                {memory.heapObjects.map((obj) => {
                  const isLinked =
                    selectedAddress !== null &&
                    (selectedAddress === obj.address ||
                      selectedAddress === obj.scpLink);
                  return (
                    <button
                      key={obj.address}
                      type="button"
                      className={`mem-object-card mem-object-card--heap ${
                        isLinked ? 'mem-card--linked' : ''
                      } ${obj.state === 'gc_eligible' ? 'heap-block--gc' : ''}`}
                      onClick={() => toggleAddress(obj.address)}
                    >
                      <span
                        className="mem-port mem-port--left mem-port--heap"
                        data-port-to={obj.address}
                        aria-hidden="true"
                      />
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          width: '100%',
                        }}
                      >
                        <span className="mem-obj-addr mem-obj-addr--heap">
                          {obj.address}
                        </span>
                        <span className="mem-panel-sub">
                          {obj.refCount === 0
                            ? 'GC Eligible'
                            : `${obj.refCount} ref(s)`}
                        </span>
                      </div>
                      <div className="mem-obj-val">{obj.valuePreview}</div>
                      <div className="mem-obj-meta">
                        {obj.typeLabel}
                        {obj.scpLink ? ` → ${obj.scpLink}` : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
