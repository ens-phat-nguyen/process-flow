// One canvas: the boxes and lines of the flow.
import { Background, Controls, EdgeLabelRenderer, Handle, Position, ReactFlow, ReactFlowProvider, useReactFlow, type Edge as FlowEdge, type EdgeProps, type Node as FlowNode, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { badge, type PlacedEdge, type PlacedNode, type Placed, type Point } from './layout.ts';
import { accent, embed, Icon, open, parts } from './shared.tsx';
import { t } from './text.ts';

/** A solid mark where a person must act, an outline where a person may be asked. */
export const PersonMark = ({ person }: { person: 'waits' | 'approve' | 'ask' }) => (
  <span className={`mark ${person}`}>
    <Icon name="person" />
  </span>
);

const rows = (list: string[]) => list.map((r, i) => <span key={i}>{r}</span>);

type BoxNode = FlowNode<{ node: PlacedNode; selected: boolean; faded: boolean }, 'box'>;

const BoxView = memo(({ data: { node, selected, faded } }: NodeProps<BoxNode>) => {
  const strong = node.person === 'waits' || node.person === 'approve';
  const pill = badge(node.person) && (
    <span className="pill">
      <Icon name="person" />
      {badge(node.person)}
    </span>
  );
  const small = node.kind === 'step';
  if (node.bar)
    return (
      <div className={['box', 'bar', node.bar === 'and' && 'and', selected && 'selected', faded && 'faded'].filter(Boolean).join(' ')}>
        <Handle type="target" position={Position.Top} />
        <button type="button" className="head" data-id={node.id} aria-pressed={selected}>
          <span className="title rows">{rows(node.titleRows)}</span>
        </button>
        <Handle type="source" position={Position.Bottom} />
      </div>
    );
  return (
    <div className={['box', node.kind, node.big && 'big', strong && 'human', selected && 'selected', faded && 'faded'].filter(Boolean).join(' ')}>
      <Handle type="target" position={Position.Top} />
      <button type="button" className="head" data-id={node.id} aria-pressed={selected} style={node.big ? { height: node.head } : undefined}>
        <span className="line">
          <Icon name={node.icon} color={accent(node.role)} />
          <span className="title rows">{rows(node.titleRows)}</span>
          {pill && !node.low ? pill : node.fact && <span className="fact">{node.fact}</span>}
        </span>
        {(node.subRows.length > 0 || node.asks || node.file) && (
          <span className="line sub">
            <span className="subtitle rows">{rows(node.subRows)}</span>
            {node.file && (
              <span className="has-file">
                <Icon name="file" label={t.hasFile} />
              </span>
            )}
            {node.asks && (
              <span className="asks">
                <Icon name="person" label={small ? t.mayAsk : undefined} />
                {!small && t.mayAsk}
              </span>
            )}
          </span>
        )}
        {pill && node.low && <span className="line">{pill}</span>}
      </button>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
});

/** The computed path, with rounded corners. */
function path(points: Point[], radius = 8): string {
  const p = points.filter((q, i) => i === 0 || Math.hypot(q.x - points[i - 1].x, q.y - points[i - 1].y) > 0.5);
  let d = `M${p[0].x},${p[0].y}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const toward = (q: Point) => {
      const length = Math.hypot(q.x - b.x, q.y - b.y);
      const r = Math.min(radius, length / 2) / length;
      return `${b.x + (q.x - b.x) * r},${b.y + (q.y - b.y) * r}`;
    };
    d += `L${toward(a)}Q${b.x},${b.y} ${toward(c)}`;
  }
  const end = p[p.length - 1];
  return `${d}L${end.x},${end.y}`;
}

function arrow(points: Point[]): string {
  const end = points[points.length - 1];
  const from = [...points].reverse().find((q) => Math.hypot(q.x - end.x, q.y - end.y) > 0.5) ?? end;
  const angle = Math.atan2(end.y - from.y, end.x - from.x);
  const at = (turn: number) => `${end.x - 7 * Math.cos(angle + turn)},${end.y - 7 * Math.sin(angle + turn)}`;
  return `M${at(0.5)}L${end.x},${end.y}L${at(-0.5)}Z`;
}

type LineEdge = FlowEdge<{ line: PlacedEdge; cls: string }, 'line'>;

const Line = memo(({ data }: EdgeProps<LineEdge>) => {
  const { line: e, cls } = data!;
  const l = e.labelBox;
  return (
    <>
      <g className={`wire ${cls}`} data-edge={e.id}>
        <path className="stroke" d={path(e.points)} />
        <path className="head" d={arrow(e.points)} />
        <path className="hit" d={path(e.points)}>
          <title>{e.when}</title>
        </path>
      </g>
      {l && (
        <EdgeLabelRenderer>
          <button
            type="button"
            tabIndex={-1}
            className={`label rows nodrag nopan ${cls}`}
            style={{ transform: `translate(${l.x}px, ${l.y}px)`, width: l.width, height: l.height }}
            title={e.when}
            data-edge={e.id}
            onClick={() => open(e.ref)}
          >
            {rows(l.rows)}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

const nodeTypes = { box: BoxView };
const edgeTypes = { line: Line };

/** The left and right edge of the normal path: the widest of the things the middle line runs through. */
function column(p: Placed): [number, number] {
  const on = p.nodes.filter((n) => n.x < p.spine && n.x + n.width > p.spine);
  return on.length ? [Math.min(...on.map((n) => n.x)), Math.max(...on.map((n) => n.x + n.width))] : [0, p.width];
}

/**
 * The first view: the top of the drawing, at full size when the normal path fits across. On a wide screen
 * the path is in the middle. On a phone no width is wasted: the path's own edges are what is centred. When
 * the whole drawing does not fit, no box is left half in sight: the view is made a little smaller until
 * each box is in it or out of it.
 */
export function firstView(p: Placed, width: number, height: number) {
  const [from, to] = column(p);
  const middle = width < 600 ? (from + to) / 2 : p.spine;
  let zoom = Math.min(1, (width - 16) / (2 * Math.max(middle - from, to - middle, 150)));
  if ((width - 24) / p.width >= 0.7) zoom = Math.min(zoom, (width - 24) / p.width);
  const at = (z: number) => (p.width * z <= width - 16 ? (width - p.width * z) / 2 : width / 2 - middle * z);
  const cut = (z: number, x: number) =>
    [...p.nodes, ...p.edges.flatMap((e) => (e.labelBox ? [{ ...e.labelBox, x: e.labelBox.x - 8, width: e.labelBox.width + 16 }] : []))].filter((n) => {
      if (16 + n.y * z > height) return false;
      const left = x + n.x * z;
      const right = left + n.width * z;
      return (left < 2 && right > 2) || (left < width - 2 && right > width - 2);
    });
  // A little smaller, or a little to one side while the normal path stays in sight, until nothing is cut.
  // Failing that, the view that cuts the least.
  let best = { zoom, x: at(zoom), y: 16 };
  let least = Infinity;
  for (let z = zoom; z > zoom * 0.65 && least; z -= 0.005) {
    const slack = Math.max(0, (width - 4 - (to - from) * z) / 2);
    for (let d = 0; d <= slack && least; d += 3)
      for (const x of [at(z) - d, at(z) + d]) {
        const n = cut(z, x).length;
        if (n < least) (best = { zoom: z, x, y: 16 }), (least = n);
      }
  }
  return best;
}

function Inner({ placed, selected }: { placed: Placed; selected?: string }) {
  const flow = useReactFlow();
  const el = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string>();
  const sized = placed.nodes;
  const absolute = (n: PlacedNode) => ({ x: n.x, y: n.y });
  // Top to bottom, a stage before its steps, so that Tab walks the flow.
  const inOrder = useMemo(() => [...sized].sort((a, b) => a.y - b.y || a.x - b.x), [placed]);
  // A thing of an extra tab has no box of its own: the boxes that use it are marked and the others step back.
  const uses = useMemo(() => new Set(selected ? (parts[selected]?.uses ?? []) : []), [selected]);
  const lit = (n: PlacedNode) => uses.has(n.ref) || (!!n.stage && uses.has(sized.find((s) => s.id === n.stage)?.ref ?? ''));
  const holds = (n: PlacedNode) => !!n.frame && sized.some((s) => s.stage === n.id && lit(s));
  const nodes = useMemo<BoxNode[]>(
    () => inOrder.map((n) => ({ id: n.id, position: { x: n.x, y: n.y }, zIndex: n.big ? 0 : 6, width: n.width, height: n.height, type: 'box', data: { node: n, selected: n.ref === selected || uses.has(n.ref), faded: uses.size > 0 && !lit(n) && !holds(n) } })),
    [placed, selected],
  );
  const edges = useMemo<LineEdge[]>(
    () =>
      placed.edges.map((e) => {
        const mine = hover !== undefined && (e.source === hover || e.target === hover);
        const chosen = selected !== undefined && e.ref === selected;
        const state = chosen || mine ? 'strong' : hover !== undefined || uses.size ? 'faded' : '';
        // Later entries are painted on top: the normal path and the strong lines cover the others.
        return { id: e.id, type: 'line', source: e.source, target: e.target, zIndex: 2 + (state === 'strong' ? 2 : e.way === 'main' ? 1 : 0), data: { line: e, cls: `${e.way} ${state}` } };
      }),
    [placed, selected, hover],
  );

  const picked = () => sized.find((n) => n.ref === selected);
  const centre = (node: PlacedNode) => {
    const { x, y } = absolute(node);
    const zoom = flow.getZoom();
    const { clientWidth: width, clientHeight: height } = el.current!;
    // A tall box shows from its top.
    const middle = node.height * zoom > height - 40 ? y + (height / 2 - 24) / zoom : y + node.height / 2;
    const across = node.width * zoom > width - 24 ? x + (width / 2 - 12) / zoom : x + node.width / 2;
    flow.setCenter(across, middle, { zoom, duration: 250 });
  };
  const visible = (node: PlacedNode) => {
    const view = flow.getViewport();
    const left = absolute(node).x * view.zoom + view.x;
    const top = absolute(node).y * view.zoom + view.y;
    const height = (node.big ? node.head : node.height) * view.zoom;
    return top >= 0 && top + height <= el.current!.clientHeight && left >= 0 && left + node.width * view.zoom <= el.current!.clientWidth;
  };
  const [ready, setReady] = useState(false);
  // The panel takes room from the canvas first, then the picked box is brought into what is left.
  useEffect(() => {
    if (embed || !ready || !selected) return;
    const timer = setTimeout(() => {
      const users = sized.filter((n) => uses.has(n.ref));
      if (users.length) {
        // The top of the canvas is left free: the bar that names what is marked stands there.
        const clear = (n: PlacedNode) => visible(n) && n.y * flow.getZoom() + flow.getViewport().y > 80;
        if (el.current && el.current.clientWidth > 0 && !users.every(clear)) flow.fitView({ nodes: users.map((n) => ({ id: n.id })), maxZoom: Math.max(flow.getZoom(), 0.5), padding: { top: '96px', bottom: '32px', x: '24px' }, duration: 250 });
        return;
      }
      const node = picked();
      if (node && el.current && el.current.clientWidth > 0 && !visible(node)) centre(node);
    }, 60);
    return () => clearTimeout(timer);
  }, [ready, selected]);

  // Inside another page the whole drawing lies flat at the width it gets, and tells that page its height.
  const lie = () => {
    const width = el.current!.clientWidth;
    // A hidden frame has no width; it is laid out when it is shown.
    if (width < 50) return;
    // Only what is drawn counts: a drawing with side boxes on one side is not held in the middle.
    const xs = [...placed.nodes, ...placed.edges.flatMap((e) => (e.labelBox ? [e.labelBox] : []))].flatMap((b) => [b.x, b.x + b.width]);
    xs.push(...placed.edges.flatMap((e) => e.points.map((p) => p.x)));
    const left = Math.min(...xs);
    const drawn = Math.max(...xs) - left;
    const zoom = Math.min(1, (width - 24) / drawn);
    flow.setViewport({ zoom, x: (width - drawn * zoom) / 2 - left * zoom, y: 12 });
    parent.postMessage({ flowHeight: Math.ceil(placed.height * zoom) + 24 }, '*');
  };
  useEffect(() => {
    if (!embed || !ready) return;
    addEventListener('resize', lie);
    return () => removeEventListener('resize', lie);
  }, [ready, placed]);

  const start = () => {
    if (!el.current) return;
    if (embed) return (lie(), setReady(true));
    flow.setViewport(firstView(placed, el.current.clientWidth, el.current.clientHeight));
    setReady(true);
  };

  return (
    <div
      className="canvas"
      ref={el}
      onFocus={(event) => {
        const target = event.target as HTMLElement;
        const id = target.dataset?.id;
        if (!id || !target.matches(':focus-visible')) return;
        setHover(id);
        const node = sized.find((n) => n.id === id);
        if (node && !embed && !visible(node)) centre(node);
      }}
      onBlur={() => setHover(undefined)}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        zIndexMode="manual"
        minZoom={0.15}
        maxZoom={2}
        panOnScroll={!embed}
        panOnDrag={!embed}
        zoomOnScroll={!embed}
        zoomOnPinch={!embed}
        zoomOnDoubleClick={!embed}
        preventScrolling={!embed}
        onInit={start}
        onNodeClick={(_, n) => open(sized.find((s) => s.id === n.id)!.ref)}
        onEdgeClick={(_, e) => open((e.data as { line: PlacedEdge }).line.ref)}
        onNodeMouseEnter={(_, n) => setHover(n.id)}
        onNodeMouseLeave={() => setHover(undefined)}
      >
        <Background color="#d5d8dd" gap={24} />
        {!embed && <Controls showInteractive={false} position="bottom-right" fitViewOptions={{ padding: '24px' }} />}
      </ReactFlow>
    </div>
  );
}

export const Canvas = (props: { placed: Placed; selected?: string }) => (
  <ReactFlowProvider>
    <Inner {...props} />
  </ReactFlowProvider>
);
