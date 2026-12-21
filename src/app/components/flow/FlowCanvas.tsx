'use client';

// Node-graph editor for an event flow. Milestones and steps become React Flow nodes;
// milestones are chained left-to-right by sortOrder, and each step draws an edge from
// its parent milestone. Drag nodes to arrange, connect a milestone to a step to reassign
// it, reconnect the milestone chain to reorder. Reuses the same PATCH actions as
// FlowEditor.tsx — plus two extras: `save_layout` and `reorder_milestones`.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  addEdge,
  useEdgesState,
  useNodesState,
  type Node,
  type Edge,
  type Connection,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useT } from '@/lib/LanguageContext';
import { useToast } from '@/app/components/Toast';
import { sortMilestones, type FlowMilestone, type FlowStep, type XY } from '@/lib/flowMilestones';
import type { EditableFlow } from './FlowEditor';
import { btnPrimary, btnGhost, STATUS_BADGE, TrashIcon, EditIcon } from './FlowParts';

const MILESTONE_W = 220;
const STEP_W = 240;
const COL_GAP = 80;
const ROW_GAP = 20;
const MILESTONE_Y = 40;
const STEP_Y = 180;
const STEP_H = 92;

type MilestoneNodeData = {
  label: string;
  time?: string;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
  canManage: boolean;
};

type StepNodeData = {
  label: string;
  description?: string;
  status: FlowStep['status'];
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
  canManage: boolean;
};

function MilestoneNodeView({ id, data, selected }: NodeProps<Node<MilestoneNodeData>>) {
  return (
    <div
      className={`rounded-xl border bg-g-surface shadow-google-1 ${selected ? 'border-google-blue' : 'border-g-border'}`}
      style={{ width: MILESTONE_W }}
    >
      {/* Chain: previous milestone connects into here (left), this one connects out of right. */}
      <Handle id="chain-in" type="target" position={Position.Left} className="!bg-google-blue !w-2.5 !h-2.5" />
      <Handle id="chain-out" type="source" position={Position.Right} className="!bg-google-blue !w-2.5 !h-2.5" />
      {/* Steps hang off the bottom. */}
      <Handle id="step-out" type="source" position={Position.Bottom} className="!bg-google-blue !w-2.5 !h-2.5" />
      <div className="flex items-center justify-between px-3 py-2 bg-google-blue-light rounded-t-xl">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-google-blue">Milestone</span>
        {data.time && (
          <span className="text-[12px] font-semibold tabular-nums text-google-blue">{data.time}</span>
        )}
      </div>
      <div className="px-3 py-2.5">
        <div className="text-[14px] font-medium text-g-text truncate">{data.label}</div>
      </div>
      {data.canManage && (
        <div className="flex items-center justify-end gap-1 px-2 pb-2">
          <button
            type="button"
            title="Rename"
            onClick={() => data.onRename(id)}
            className="w-7 h-7 rounded-md hover:bg-g-bg text-g-text-2 flex items-center justify-center"
          >
            <EditIcon />
          </button>
          <button
            type="button"
            title="Delete"
            onClick={() => data.onDelete(id)}
            className="w-7 h-7 rounded-md hover:bg-g-bg text-google-red flex items-center justify-center"
          >
            <TrashIcon />
          </button>
        </div>
      )}
    </div>
  );
}

function StepNodeView({ id, data, selected }: NodeProps<Node<StepNodeData>>) {
  const status = data.status || 'pending';
  return (
    <div
      className={`rounded-xl border bg-g-surface shadow-google-1 ${selected ? 'border-google-blue' : 'border-g-border'}`}
      style={{ width: STEP_W }}
    >
      <Handle type="target" position={Position.Top} className="!bg-g-text-3 !w-2.5 !h-2.5" />
      <div className="flex items-start justify-between px-3 py-2 gap-2">
        <span className="text-[14px] font-medium text-g-text truncate">{data.label}</span>
        <span className={`text-[10px] py-0.5 px-2 rounded-xl font-medium whitespace-nowrap ${STATUS_BADGE[status]}`}>{status}</span>
      </div>
      {data.description && (
        <div className="px-3 pb-2 text-[12px] text-g-text-2 truncate">{data.description}</div>
      )}
      {data.canManage && (
        <div className="flex items-center justify-end gap-1 px-2 pb-2">
          <button
            type="button"
            title="Rename"
            onClick={() => data.onRename(id)}
            className="w-7 h-7 rounded-md hover:bg-g-bg text-g-text-2 flex items-center justify-center"
          >
            <EditIcon />
          </button>
          <button
            type="button"
            title="Delete"
            onClick={() => data.onDelete(id)}
            className="w-7 h-7 rounded-md hover:bg-g-bg text-google-red flex items-center justify-center"
          >
            <TrashIcon />
          </button>
        </div>
      )}
    </div>
  );
}

const nodeTypes = { milestone: MilestoneNodeView, step: StepNodeView };

// Computes a default (x, y) for nodes that have no stored position: milestones on the top
// row in sortOrder (left→right), their steps stacked underneath; General-group steps go
// to the leftmost column.
function autoLayout(flow: EditableFlow): { milestonePos: Record<string, XY>; stepPos: Record<string, XY> } {
  const milestones = sortMilestones(flow.milestones || []);
  const steps = flow.steps || [];
  const general = steps.filter(s => !s.milestone || !milestones.some(m => m._id === s.milestone));

  const msPos: Record<string, XY> = {};
  const stPos: Record<string, XY> = {};
  const colWidth = STEP_W + COL_GAP;

  let column = 0;
  if (general.length > 0) {
    general.forEach((s, i) => {
      stPos[s._id] = { x: column * colWidth, y: STEP_Y + i * (STEP_H + ROW_GAP) };
    });
    column += 1;
  }
  milestones.forEach(m => {
    const colX = column * colWidth;
    msPos[m._id] = { x: colX + (STEP_W - MILESTONE_W) / 2, y: MILESTONE_Y };
    const children = steps.filter(s => s.milestone === m._id);
    children.forEach((s, i) => {
      stPos[s._id] = { x: colX, y: STEP_Y + i * (STEP_H + ROW_GAP) };
    });
    column += 1;
  });
  return { milestonePos: msPos, stepPos: stPos };
}

interface Props {
  apiUrl: string;
  flow: EditableFlow;
  onChange: (flow: EditableFlow) => void;
  canManage: boolean;
  canUpdate: boolean;
}

function FlowCanvasInner({ apiUrl, flow, onChange, canManage }: Props) {
  const t = useT();
  const te = t.eventFlow;
  const tc = te.canvas;
  const tm = t.flowMilestones;
  const toast = useToast();

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [busy, setBusy] = useState(false);
  const [dirtyLayout, setDirtyLayout] = useState(false);
  const flowRef = useRef(flow);
  flowRef.current = flow;

  // Rebuild nodes + edges from the authoritative flow prop whenever it changes.
  useEffect(() => {
    const auto = autoLayout(flow);
    const milestones = flow.milestones || [];
    const steps = flow.steps || [];
    const nextNodes: Node[] = [
      ...milestones.map<Node>(m => ({
        id: `m:${m._id}`,
        type: 'milestone',
        position: m.position || auto.milestonePos[m._id] || { x: 0, y: 0 },
        data: {
          label: m.label,
          time: m.time,
          onRename: handleRenameMilestone,
          onDelete: handleDeleteMilestone,
          canManage,
        } satisfies MilestoneNodeData,
      })),
      ...steps.map<Node>(s => ({
        id: `s:${s._id}`,
        type: 'step',
        position: s.position || auto.stepPos[s._id] || { x: 0, y: 0 },
        data: {
          label: s.label,
          description: s.description,
          status: s.status,
          onRename: handleRenameStep,
          onDelete: handleDeleteStep,
          canManage,
        } satisfies StepNodeData,
      })),
    ];
    const orderedMilestones = sortMilestones(milestones);
    const stepEdges: Edge[] = steps
      .filter(s => s.milestone && milestones.some(m => m._id === s.milestone))
      .map(s => ({
        id: `e:step:${s.milestone}->${s._id}`,
        source: `m:${s.milestone}`,
        sourceHandle: 'step-out',
        target: `s:${s._id}`,
        animated: false,
        style: { stroke: 'var(--g-text-3, #9aa0a6)' },
      }));
    const chainEdges: Edge[] = [];
    for (let i = 0; i < orderedMilestones.length - 1; i++) {
      const a = orderedMilestones[i];
      const b = orderedMilestones[i + 1];
      chainEdges.push({
        id: `e:chain:${a._id}->${b._id}`,
        source: `m:${a._id}`,
        sourceHandle: 'chain-out',
        target: `m:${b._id}`,
        targetHandle: 'chain-in',
        animated: true,
        style: { stroke: 'var(--google-blue, #1a73e8)', strokeWidth: 2 },
        data: { kind: 'chain' },
      });
    }
    const nextEdges: Edge[] = [...chainEdges, ...stepEdges];
    setNodes(nextNodes);
    setEdges(nextEdges);
    setDirtyLayout(false);
    // handlers are stable refs below; eslint-disable not needed since they read flowRef.current
  }, [flow, canManage, setNodes, setEdges]); // eslint-disable-line react-hooks/exhaustive-deps

  async function patch(body: object, successMsg?: string) {
    setBusy(true);
    try {
      const res = await fetch(apiUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onChange(data.flowInstance);
      if (successMsg) toast(successMsg);
      return true;
    } catch (err: any) {
      toast(err?.message || te.notifications.saveFailed, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function handleRenameMilestone(id: string) {
    if (!canManage) return;
    const raw = id.replace(/^m:/, '');
    const m = (flowRef.current.milestones || []).find(x => x._id === raw);
    if (!m) return;
    const next = window.prompt(tm.milestone, m.label);
    if (next == null) return;
    const trimmed = next.trim();
    if (!trimmed || trimmed === m.label) return;
    patch({ action: 'update_milestone', milestoneId: raw, label: trimmed }, tm.updated);
  }

  function handleDeleteMilestone(id: string) {
    if (!canManage) return;
    const raw = id.replace(/^m:/, '');
    const m = (flowRef.current.milestones || []).find(x => x._id === raw);
    if (!m) return;
    if (!window.confirm(tm.removeConfirm(m.label))) return;
    patch({ action: 'remove_milestone', milestoneId: raw }, tm.removed);
  }

  function handleRenameStep(id: string) {
    if (!canManage) return;
    const raw = id.replace(/^s:/, '');
    const s = (flowRef.current.steps || []).find(x => x._id === raw);
    if (!s) return;
    const next = window.prompt(te.stepLabelPlaceholder, s.label);
    if (next == null) return;
    const trimmed = next.trim();
    if (!trimmed || trimmed === s.label) return;
    patch({ action: 'update_step', stepId: raw, label: trimmed });
  }

  function handleDeleteStep(id: string) {
    if (!canManage) return;
    const raw = id.replace(/^s:/, '');
    patch({ action: 'remove_step', stepId: raw }, te.notifications.stepDeleted);
  }

  // Reorders milestones by inserting `movingId` directly after `anchorId`
  // (or to the front when anchorId is null), then renumbers sortOrder.
  function reorderMilestonesAfter(anchorId: string | null, movingId: string) {
    const ordered = sortMilestones(flowRef.current.milestones || []).map(m => m._id);
    const without = ordered.filter(id => id !== movingId);
    const at = anchorId ? without.indexOf(anchorId) + 1 : 0;
    without.splice(at, 0, movingId);
    const payload = without.map((_id, i) => ({ _id, sortOrder: i }));
    return patch({ action: 'reorder_milestones', milestones: payload }, tm.moved);
  }

  const onConnect = useCallback((conn: Connection) => {
    if (!canManage) return;
    const src = conn.source || '';
    const tgt = conn.target || '';
    // Milestone → milestone: reorder the chain.
    if (src.startsWith('m:') && tgt.startsWith('m:')) {
      const anchor = src.slice(2);
      const moving = tgt.slice(2);
      if (anchor === moving) return;
      reorderMilestonesAfter(anchor, moving);
      return;
    }
    // Milestone → step: reassign the step.
    if (src.startsWith('m:') && tgt.startsWith('s:')) {
      const milestoneId = src.slice(2);
      const stepId = tgt.slice(2);
      setEdges(eds => addEdge(conn, eds));
      patch({ action: 'move_step', stepId, milestoneId }, tm.moved);
    }
  }, [canManage]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleEdgesDelete = useCallback((deleted: Edge[]) => {
    if (!canManage) return;
    for (const e of deleted) {
      // Chain edges are structural — they come back on the next re-render; nothing to unassign.
      if ((e.data as any)?.kind === 'chain') continue;
      const tgt = e.target;
      if (!tgt?.startsWith('s:')) continue;
      patch({ action: 'move_step', stepId: tgt.slice(2), milestoneId: null }, tm.moved);
    }
  }, [canManage]); // eslint-disable-line react-hooks/exhaustive-deps

  const nodesChangeWrapped = useCallback<typeof onNodesChange>(changes => {
    const positionChanges = changes.getByType('position');
    if (positionChanges.some(c => c.dragging === false)) setDirtyLayout(true);
    onNodesChange(changes);
  }, [onNodesChange]);

  async function addMilestone() {
    if (!canManage) return;
    const label = window.prompt(tm.milestoneNamePlaceholder, tc.milestoneDefault);
    if (label == null) return;
    const trimmed = label.trim();
    if (!trimmed) return;
    await patch({ action: 'add_milestone', label: trimmed, time: '' }, tm.added);
  }

  async function addStep() {
    if (!canManage) return;
    const label = window.prompt(te.stepLabelPlaceholder, tc.stepDefault);
    if (label == null) return;
    const trimmed = label.trim();
    if (!trimmed) return;
    await patch({ action: 'add_step', label: trimmed, description: '', milestoneId: null }, te.notifications.stepAdded);
  }

  async function saveLayout() {
    if (!canManage) return;
    const msPayload: { _id: string; position: XY }[] = [];
    const stPayload: { _id: string; position: XY }[] = [];
    nodes.forEach(n => {
      const pos = { x: Math.round(n.position.x), y: Math.round(n.position.y) };
      if (n.id.startsWith('m:')) msPayload.push({ _id: n.id.slice(2), position: pos });
      else if (n.id.startsWith('s:')) stPayload.push({ _id: n.id.slice(2), position: pos });
    });
    const ok = await patch({ action: 'save_layout', milestones: msPayload, steps: stPayload }, tc.layoutSaved);
    if (ok) setDirtyLayout(false);
  }

  function runAutoLayout() {
    const auto = autoLayout(flowRef.current);
    setNodes(ns =>
      ns.map(n => {
        if (n.id.startsWith('m:')) {
          const p = auto.milestonePos[n.id.slice(2)];
          return p ? { ...n, position: p } : n;
        }
        if (n.id.startsWith('s:')) {
          const p = auto.stepPos[n.id.slice(2)];
          return p ? { ...n, position: p } : n;
        }
        return n;
      }),
    );
    setDirtyLayout(true);
  }

  const toolbarBtnPrimary = `${btnPrimary} bg-google-blue text-white hover:bg-google-blue-dark`;
  const toolbarBtnOutline = `${btnPrimary} border border-solid border-g-border bg-g-surface text-g-text hover:bg-g-bg`;

  return (
    <div className="h-full w-full flex flex-col">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-g-border bg-g-surface">
        {canManage && (
          <>
            <button type="button" disabled={busy} onClick={addMilestone} className={toolbarBtnOutline}>
              + {tc.addMilestone}
            </button>
            <button type="button" disabled={busy} onClick={addStep} className={toolbarBtnOutline}>
              + {tc.addStep}
            </button>
            <button type="button" disabled={busy} onClick={runAutoLayout} className={btnGhost}>
              {tc.autoLayout}
            </button>
            <div className="flex-1" />
            {dirtyLayout && <span className="text-xs text-g-text-2">{tc.unsavedLayout}</span>}
            <button type="button" disabled={busy || !dirtyLayout} onClick={saveLayout} className={toolbarBtnPrimary}>
              {tc.saveLayout}
            </button>
          </>
        )}
        {!canManage && <span className="text-sm text-g-text-2">{tc.hint}</span>}
      </div>
      <div className="flex-1 min-h-0">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={nodesChangeWrapped}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onEdgesDelete={handleEdgesDelete}
          nodesConnectable={canManage}
          nodesDraggable={canManage}
          edgesReconnectable={false}
          fitView
          proOptions={{ hideAttribution: true }}
        >
          <Background />
          <Controls />
          <MiniMap pannable zoomable />
        </ReactFlow>
      </div>
      {canManage && (
        <div className="px-4 py-2 text-xs text-g-text-2 border-t border-g-border bg-g-surface">{tc.hint}</div>
      )}
    </div>
  );
}

export default function FlowCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <FlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
