import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';

import { type categories, type category, flatten } from '@/features/catalog';
import { useText } from '@/shared/i18n';
import { ErrorBox, useLimit } from '@/shared/ui/feedback';

import { admin } from '../api/admin';
type Node = z.infer<typeof category>;
function Zone({ id, label }: { id: string; label: string }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <span ref={setNodeRef} className={'zone ' + (isOver ? 'over' : '')}>
      {label}
    </span>
  );
}
function TreeRow({
  node,
  select,
  disabled,
}: {
  node: Node;
  select: (id: string) => void;
  disabled: boolean;
}) {
  const t = useText();
  const { setNodeRef, listeners, attributes } = useDraggable({ id: node.id, disabled });
  return (
    <li>
      <div className="tree-row">
        <button
          ref={setNodeRef}
          {...listeners}
          {...attributes}
          aria-label={t('Move') + ' ' + node.name}
        >
          ⠿
        </button>
        <button
          onClick={() => {
            select(node.id);
          }}
        >
          {node.name}
        </button>
        <Zone id={'before:' + node.id} label={t('Before')} />
        <Zone id={'inside:' + node.id} label={t('Inside')} />
      </div>
      {node.children.length > 0 && (
        <ul>
          {node.children.map((n) => (
            <TreeRow key={n.id} node={n} select={select} disabled={disabled} />
          ))}
        </ul>
      )}
    </li>
  );
}
export function CategoryTree({ nodes, select }: { nodes: Node[]; select: (id: string) => void }) {
  const qc = useQueryClient(),
    wait = useLimit(),
    t = useText();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const m = useMutation({
    mutationFn: ({
      node,
      parent,
      position,
    }: {
      node: Node;
      parent: string | null;
      position: number;
    }) =>
      admin.category(node.id, { name: node.name, slug: node.slug, parent_id: parent, position }),
    onMutate: async ({ node, parent, position }) => {
      await qc.cancelQueries({ queryKey: ['categories'] });
      const previous = qc.getQueryData<Awaited<ReturnType<typeof categories>>>(['categories']);
      const moved = { ...node, position };
      function rebuild(level: Node[], at: string | null): Node[] {
        const next = level
          .filter((n) => n.id !== node.id)
          .map((n) => ({ ...n, children: rebuild(n.children, n.id) }));
        if (at === parent) next.push(moved);
        return next.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
      }
      qc.setQueryData(['categories'], { data: rebuild(nodes, null) });
      return previous;
    },
    onError: (_e, _v, previous) => {
      if (previous) qc.setQueryData(['categories'], previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  });
  return (
    <>
      <ErrorBox error={m.error} />
      <DndContext
        sensors={sensors}
        onDragEnd={(e) => {
          if (!e.over) return;
          const all = flatten(nodes),
            node = all.find((n) => n.id === e.active.id);
          if (!node) return;
          const [mode, id] = String(e.over.id).split(':');
          const target = all.find((n) => n.id === id);
          if (
            target?.id === node.id ||
            (target && flatten(node.children).some((n) => n.id === target.id))
          )
            return;
          const parent =
            mode === 'inside'
              ? (target?.id ?? null)
              : (all.find((n) => n.children.some((x) => x.id === id))?.id ?? null);
          const level = parent ? (all.find((n) => n.id === parent)?.children ?? []) : nodes;
          const position =
            mode === 'before'
              ? Math.max(0, (target?.position ?? 0) - 1)
              : Math.max(0, ...level.map((n) => n.position)) + 1;
          m.mutate({ node, parent, position });
        }}
      >
        <Zone id="root" label={t('Move to top level')} />
        <ul className="tree">
          {nodes.map((n) => (
            <TreeRow key={n.id} node={n} select={select} disabled={m.isPending || wait > 0} />
          ))}
        </ul>
      </DndContext>
    </>
  );
}
