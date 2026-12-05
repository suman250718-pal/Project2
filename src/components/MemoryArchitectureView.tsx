'use client';

import { useState } from 'react';
import type { MemorySnapshot } from '@/lib/types';

interface MemoryArchitectureViewProps {
  memory: MemorySnapshot;
  onNullifySlot?: (varName: string) => void;
}

export function MemoryArchitectureView({
  memory,
  onNullifySlot,
}: MemoryArchitectureViewProps) {
  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);

  function toggleAddress(addr?: string) {
    if (!addr) return;
    setSelectedAddress((prev) => (prev === addr ? null : addr));
  }

  return (
    <div style={{ marginTop: '1rem' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <h3 className="section-heading" style={{ fontSize: '0.98rem' }}>
          Live Memory Allocation (Stack, Heap, SCP &amp; Static Area)
        </h3>
        {selectedAddress ? (
          <button
            type="button"
            className="example-chip example-chip--selected"
            style={{ minHeight: '32px' }}
            onClick={() => setSelectedAddress(null)}
          >
            Tracing {selectedAddress} (Tap to clear)
          </button>
        ) : (
          <span className="helper-hint">
            Tap any pointer, Heap block, or SCP entry to trace linked references
          </span>
        )}
      </div>

      <div className="memory-architecture-grid">
        {/* Stack Area */}
        <section
          className="memory-region memory-region--stack"
          aria-label="Stack Area"
        >
          <div className="memory-region-header">
            <h4 className="memory-region-title">Stack Area (Call Stack)</h4>
            <span className="count-pill">
              {memory.stackFrames.length} frame(s)
            </span>
          </div>

          {memory.stackFrames.length === 0 ? (
            <div className="helper-hint">No active stack frames.</div>
          ) : (
            [...memory.stackFrames].reverse().map((frame) => (
              <div
                key={frame.id}
                className={`stack-frame-card ${
                  frame.status === 'active'
                    ? 'stack-frame-card--active'
                    : frame.status === 'returning'
                      ? 'stack-frame-card--returning'
                      : ''
                }`}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                  }}
                >
                  <span>{frame.functionName}</span>
                  <span className="action-chip">{frame.status}</span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  ret: {frame.returnAddress}
                </div>

                {frame.slots.length === 0 ? (
                  <div className="helper-hint" style={{ fontSize: '0.75rem' }}>
                    (no locals yet)
                  </div>
                ) : (
                  frame.slots.map((slot) => {
                    const isLinked =
                      selectedAddress !== null &&
                      slot.targetAddress === selectedAddress;
                    return (
                      <div
                        key={slot.name}
                        style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}
                      >
                        <button
                          type="button"
                          className={`memory-slot-btn ${
                            isLinked ? 'memory-slot-btn--linked' : ''
                          }`}
                          onClick={() => toggleAddress(slot.targetAddress)}
                        >
                          <span>{slot.name}</span>
                          <span>{slot.value}</span>
                        </button>
                        {onNullifySlot &&
                          frame.status === 'active' &&
                          slot.type === 'reference' && (
                            <button
                              type="button"
                              className="example-chip"
                              style={{
                                minHeight: '30px',
                                padding: '0.15rem 0.5rem',
                                fontSize: '0.72rem',
                              }}
                              title={`Set ${slot.name} = null`}
                              onClick={() => onNullifySlot(slot.name)}
                            >
                              null
                            </button>
                          )}
                      </div>
                    );
                  })
                )}
              </div>
            ))
          )}
        </section>

        {/* Heap Area */}
        <section
          className="memory-region memory-region--heap"
          aria-label="Heap Area"
        >
          <div className="memory-region-header">
            <h4 className="memory-region-title">Heap Area (Objects)</h4>
            <span className="count-pill">
              {memory.heapObjects.length} object(s)
            </span>
          </div>

          {memory.heapObjects.length === 0 ? (
            <div className="helper-hint">No objects allocated on Heap.</div>
          ) : (
            memory.heapObjects.map((obj) => {
              const isLinked =
                selectedAddress !== null &&
                (selectedAddress === obj.address ||
                  selectedAddress === obj.scpLink);
              return (
                <button
                  key={obj.address}
                  type="button"
                  className={`heap-block ${
                    isLinked ? 'heap-block--linked' : ''
                  } ${obj.state === 'gc_eligible' ? 'heap-block--gc' : ''}`}
                  onClick={() => toggleAddress(obj.address)}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      width: '100%',
                    }}
                  >
                    <span className="addr-badge">{obj.address}</span>
                    <span className="action-chip">
                      {obj.refCount === 0
                        ? 'GC Eligible (0 refs)'
                        : `${obj.refCount} ref(s)`}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                    {obj.typeLabel}
                  </div>
                  <div
                    style={{
                      fontFamily: 'ui-monospace, monospace',
                      fontSize: '0.78rem',
                      wordBreak: 'break-word',
                    }}
                  >
                    {obj.valuePreview}
                    {obj.scpLink ? ` (SCP -> ${obj.scpLink})` : ''}
                  </div>
                </button>
              );
            })
          )}
        </section>

        {/* String Constant Pool (SCP) */}
        <section
          className="memory-region memory-region--scp"
          aria-label="String Constant Pool (SCP)"
        >
          <div className="memory-region-header">
            <h4 className="memory-region-title">SCP (String Pool)</h4>
            <span className="count-pill">
              {memory.scpEntries.length} literal(s)
            </span>
          </div>

          {memory.scpEntries.length === 0 ? (
            <div className="helper-hint">
              No pooled string literals in SCP yet.
            </div>
          ) : (
            memory.scpEntries.map((entry) => {
              const isLinked = selectedAddress === entry.address;
              return (
                <button
                  key={entry.address}
                  type="button"
                  className={`heap-block ${isLinked ? 'heap-block--linked' : ''}`}
                  onClick={() => toggleAddress(entry.address)}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      width: '100%',
                    }}
                  >
                    <span className="addr-badge">{entry.address}</span>
                    <span className="action-chip">{entry.refCount} ref(s)</span>
                  </div>
                  <div
                    style={{
                      fontFamily: 'ui-monospace, monospace',
                      fontWeight: 700,
                      fontSize: '0.84rem',
                    }}
                  >
                    {entry.literalValue}
                  </div>
                </button>
              );
            })
          )}
        </section>

        {/* Method / Static Area & PC Register */}
        <section
          className="memory-region memory-region--static"
          aria-label="Method and Static Area"
        >
          <div className="memory-region-header">
            <h4 className="memory-region-title">Method / Static &amp; PC</h4>
            <span className="count-pill">PC: Line {memory.pcLine + 1}</span>
          </div>

          {memory.staticArea.map((item) => (
            <div key={item.name} className="memory-slot-btn" style={{ cursor: 'default' }}>
              <span>{item.name}</span>
              <strong>{item.value}</strong>
            </div>
          ))}

          <div className="helper-hint" style={{ fontSize: '0.76rem', marginTop: '0.2rem' }}>
            Program Counter (PC) tracks the active line; Static Area persists for the program lifetime.
          </div>
        </section>
      </div>
    </div>
  );
}
