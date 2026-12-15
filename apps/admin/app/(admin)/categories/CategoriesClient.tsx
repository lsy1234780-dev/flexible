'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import Link from 'next/link';
import { Plus, Pencil, Trash2, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { createCategory, updateCategory, deleteCategory } from '@/actions/categories';
import type { Category } from '@/types/database';
import { confirmDialog } from '@/lib/confirmDialog';
import { cn } from '@/lib/utils';
import EmptyState from '@/components/EmptyState';

interface Props {
  categories: Category[];
  productCounts: Record<string, number>;
}

interface TreeNode extends Category {
  children: TreeNode[];
  depth: number;
}

function buildTree(categories: Category[]): TreeNode[] {
  const map = new Map<string, TreeNode>();
  const roots: TreeNode[] = [];

  // 노드 초기화
  for (const cat of categories) {
    map.set(cat.id, { ...cat, children: [], depth: 0 });
  }

  // 트리 구성
  for (const cat of categories) {
    const node = map.get(cat.id)!;
    if (cat.parent_id && map.has(cat.parent_id)) {
      const parent = map.get(cat.parent_id)!;
      node.depth = parent.depth + 1;
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

function flattenTree(nodes: TreeNode[]): TreeNode[] {
  const result: TreeNode[] = [];
  function walk(list: TreeNode[], depth: number) {
    for (const node of list) {
      node.depth = depth;
      result.push(node);
      walk(node.children, depth + 1);
    }
  }
  walk(nodes, 0);
  return result;
}

// 특정 카테고리의 자손 ID 목록 (자기 자신 + 하위 전부)
function getDescendantIds(categories: Category[], id: string): Set<string> {
  const ids = new Set<string>([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const cat of categories) {
      if (cat.parent_id && ids.has(cat.parent_id) && !ids.has(cat.id)) {
        ids.add(cat.id);
        changed = true;
      }
    }
  }
  return ids;
}

export default function CategoriesClient({ categories, productCounts }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [expanded, setExpanded] = useState<Set<string>>(new Set(categories.map(c => c.id)));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState<string>('none');

  const tree = buildTree(categories);
  const flat = flattenTree(tree);

  function toggleExpand(id: string) {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // 표시할 노드 필터 (접힌 부모의 자식은 숨김)
  const visible = flat.filter(node => {
    if (node.depth === 0) return true;
    // 모든 조상이 expanded 상태인지 확인
    let current = node;
    while (current.parent_id) {
      if (!expanded.has(current.parent_id)) return false;
      const parent = flat.find(n => n.id === current.parent_id);
      if (!parent) break;
      current = parent;
    }
    return true;
  });

  function openCreate(parentIdValue?: string) {
    setEditTarget(null);
    setName('');
    setParentId(parentIdValue ?? 'none');
    setDialogOpen(true);
  }

  function openEdit(cat: Category) {
    setEditTarget(cat);
    setName(cat.name);
    setParentId(cat.parent_id ?? 'none');
    setDialogOpen(true);
  }

  function handleSubmit() {
    const pid = parentId === 'none' ? null : parentId;
    startTransition(async () => {
      const result = editTarget
        ? await updateCategory(editTarget.id, name, pid)
        : await createCategory(name, pid);

      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(editTarget ? '수정되었습니다' : '카테고리가 추가되었습니다');
        setDialogOpen(false);
        router.refresh();
      }
    });
  }

  async function handleDelete(cat: Category) {
    if (!await confirmDialog(`"${cat.name}" 카테고리를 삭제하시겠습니까?`)) return;
    startTransition(async () => {
      const result = await deleteCategory(cat.id);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success('삭제되었습니다');
        router.refresh();
      }
    });
  }

  // 부모 선택 시 자기 자신 + 하위 제외
  const parentOptions = editTarget
    ? categories.filter(c => !getDescendantIds(categories, editTarget.id).has(c.id))
    : categories;

  // 부모 옵션에 depth 표시용
  const parentFlat = flattenTree(buildTree(parentOptions));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">카테고리</h1>
          <p className="mt-1 text-[13px] break-keep text-gray-500">제품 수를 누르면 그 카테고리의 제품만 보입니다.</p>
        </div>
        <Button className="h-11 sm:h-9" onClick={() => openCreate()}>
          <Plus size={16} /> 카테고리 추가
        </Button>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="등록된 카테고리가 없습니다"
          description="카테고리를 만들어 두면 제품을 묶어서 찾을 수 있습니다"
          className="rounded-2xl bg-white shadow-sm"
        />
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-sm">
          {visible.map((node) => {
            const hasChildren = node.children.length > 0;
            const isExpanded = expanded.has(node.id);

            return (
              <li
                key={node.id}
                className="flex items-center gap-1 py-1.5 pr-3 pl-3 hover:bg-[#f5f7fb]"
                style={{ paddingLeft: `${node.depth * 24 + 12}px` }}
              >
                {hasChildren ? (
                  <button
                    type="button"
                    onClick={() => toggleExpand(node.id)}
                    aria-expanded={isExpanded}
                    aria-label={`${node.name} 하위 카테고리 ${isExpanded ? '접기' : '펼치기'}`}
                    className="grid h-11 w-8 shrink-0 place-items-center rounded-md text-gray-500 hover:text-gray-900 sm:h-8"
                  >
                    <ChevronRight size={16} className={cn('transition-transform', isExpanded && 'rotate-90')} />
                  </button>
                ) : (
                  <span className="w-8 shrink-0" />
                )}

                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
                  <span className={cn('min-w-0 truncate text-sm text-gray-900', node.depth === 0 && 'font-semibold')}>{node.name}</span>
                  <Link
                    href={`/products?category=${node.id}`}
                    className="inline-flex min-h-11 items-center text-[13px] text-blue-700 tabular-nums hover:underline sm:min-h-8"
                  >
                    제품 {productCounts[node.id] ?? 0}개
                  </Link>
                </span>

                <span className="flex shrink-0 items-center">
                  <Button variant="ghost" size="icon" className="h-11 w-10 text-gray-500 hover:text-gray-900 sm:h-8 sm:w-8" onClick={() => openCreate(node.id)} aria-label={`${node.name} 아래에 추가`} title="하위 카테고리 추가">
                    <Plus size={16} />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-11 w-10 text-gray-500 hover:text-gray-900 sm:h-8 sm:w-8" onClick={() => openEdit(node)} aria-label={`${node.name} 수정`} title="수정">
                    <Pencil size={15} />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-11 w-10 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8" onClick={() => handleDelete(node)} disabled={isPending} aria-label={`${node.name} 삭제`} title="삭제">
                    <Trash2 size={15} />
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {/* 추가/수정 다이얼로그 */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editTarget ? '카테고리 수정' : '카테고리 추가'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="category-name">이름</Label>
              <Input
                id="category-name"
                className="h-11 sm:h-9"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예) 음료, 과자류"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSubmit();
                }}
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="category-parent">상위 카테고리</Label>
              <Select value={parentId} onValueChange={setParentId}>
                <SelectTrigger id="category-parent" className="!h-11 w-full sm:!h-9">
                  <SelectValue placeholder="없음 (최상위)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">없음 (최상위)</SelectItem>
                  {parentFlat.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {'　'.repeat(cat.depth)}{cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleSubmit} disabled={isPending || !name.trim()} className="h-11 w-full sm:h-9">
              {editTarget ? '수정' : '추가'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
