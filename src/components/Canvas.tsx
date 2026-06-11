import { forwardRef, useEffect, useRef, useState } from 'react';
import { useCanvasStore } from '@/store/canvasStore';
import CanvasElementRenderer from './CanvasElementRenderer';
import type { CanvasElement } from '@/types';

interface CanvasProps {
  className?: string;
}

const Canvas = forwardRef<HTMLDivElement, CanvasProps>(({ className = '' }, ref) => {
  const {
    elements,
    selectedElementId,
    selectedElementIds,
    activeGroupId,
    canvasBackground,
    canvasWidth,
    canvasHeight,
    currentTheme,
    selectElement,
    selectMultipleElements,
    clearSelection,
    moveElement,
    resizeElement,
    updateElement,
    deleteElement,
    bringToFront,
    duplicateElement,
    groupSelected,
    ungroupSelected,
    enterGroup,
    exitGroup,
  } = useCanvasStore();

  const [isMarquee, setIsMarquee] = useState(false);
  const [marqueeStart, setMarqueeStart] = useState({ x: 0, y: 0 });
  const [marqueeEnd, setMarqueeEnd] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace')) {
        const activeElement = document.activeElement;
        if (activeElement?.tagName === 'TEXTAREA' || activeElement?.tagName === 'INPUT') {
          return;
        }
        if (selectedElementIds.length > 0) {
          e.preventDefault();
          selectedElementIds.forEach((id) => deleteElement(id));
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'd' && selectedElementId) {
        e.preventDefault();
        duplicateElement(selectedElementId);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'g' && selectedElementIds.length >= 2) {
        e.preventDefault();
        groupSelected();
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'G' && selectedElementId) {
        e.preventDefault();
        ungroupSelected();
      }
      if (e.key === 'Escape') {
        if (activeGroupId) {
          exitGroup();
        } else {
          clearSelection();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedElementIds, selectedElementId, activeGroupId, deleteElement, duplicateElement, groupSelected, ungroupSelected, exitGroup, clearSelection]);

  const getCanvasCoords = (e: React.MouseEvent | MouseEvent) => {
    const canvas = (ref as React.RefObject<HTMLDivElement>).current || canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if (e.target !== e.currentTarget) return;

    if (activeGroupId) {
      const coords = getCanvasCoords(e);
      const group = elements.find((el) => el.id === activeGroupId);
      if (group && group.childrenIds) {
        const insideChildren = group.childrenIds.some((cid) => {
          const child = elements.find((el) => el.id === cid);
          if (!child) return false;
          return (
            coords.x >= child.x &&
            coords.x <= child.x + child.width &&
            coords.y >= child.y &&
            coords.y <= child.y + child.height
          );
        });
        if (!insideChildren) {
          exitGroup();
          return;
        }
      }
    }

    if (!e.shiftKey) {
      clearSelection();
    }

    setIsMarquee(true);
    const coords = getCanvasCoords(e);
    setMarqueeStart(coords);
    setMarqueeEnd(coords);
  };

  useEffect(() => {
    if (!isMarquee) return;

    const handleMouseMove = (e: MouseEvent) => {
      const coords = getCanvasCoords(e);
      setMarqueeEnd(coords);

      const x1 = Math.min(marqueeStart.x, coords.x);
      const y1 = Math.min(marqueeStart.y, coords.y);
      const x2 = Math.max(marqueeStart.x, coords.x);
      const y2 = Math.max(marqueeStart.y, coords.y);

      let selectableElements = elements.filter((el) => {
        if (el.type === 'group') return false;
        if (activeGroupId) {
          const group = elements.find((g) => g.id === activeGroupId);
          return group?.childrenIds?.includes(el.id);
        }
        if (el.groupId) return false;
        return true;
      });

      if (!activeGroupId) {
        const groups = elements.filter((el) => el.type === 'group');
        selectableElements = [...selectableElements, ...groups];
      }

      const intersecting = selectableElements.filter((el) => {
        const ex1 = el.x;
        const ey1 = el.y;
        const ex2 = el.x + el.width;
        const ey2 = el.y + el.height;
        return !(x2 < ex1 || x1 > ex2 || y2 < ey1 || y1 > ey2);
      });

      if (intersecting.length > 0) {
        selectMultipleElements(intersecting.map((el) => el.id));
      }
    };

    const handleMouseUp = () => {
      setIsMarquee(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isMarquee, marqueeStart, elements, activeGroupId, selectMultipleElements, ref]);

  const handleCanvasClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget && !isMarquee) {
      if (!e.shiftKey && !activeGroupId) {
        clearSelection();
      }
    }
  };

  const getPatternStyle = () => {
    switch (currentTheme.pattern) {
      case 'dots':
        return {
          backgroundImage: `radial-gradient(circle, rgba(139, 105, 20, 0.08) 1px, transparent 1px)`,
          backgroundSize: '20px 20px',
        };
      case 'grid':
        return {
          backgroundImage: `
            linear-gradient(rgba(3, 105, 161, 0.06) 1px, transparent 1px),
            linear-gradient(90deg, rgba(3, 105, 161, 0.06) 1px, transparent 1px)
          `,
          backgroundSize: '25px 25px',
        };
      case 'lines':
        return {
          backgroundImage: `repeating-linear-gradient(0deg, transparent, transparent 24px, rgba(4, 120, 87, 0.08) 24px, rgba(4, 120, 87, 0.08) 25px)`,
        };
      case 'hearts':
        return {
          backgroundImage: `radial-gradient(circle at 20% 20%, rgba(219, 39, 119, 0.05) 0, transparent 40%), radial-gradient(circle at 80% 80%, rgba(219, 39, 119, 0.05) 0, transparent 40%)`,
          backgroundSize: '60px 60px',
        };
      default:
        return {};
    }
  };

  const marqueeRect = isMarquee
    ? {
        left: Math.min(marqueeStart.x, marqueeEnd.x),
        top: Math.min(marqueeStart.y, marqueeEnd.y),
        width: Math.abs(marqueeEnd.x - marqueeStart.x),
        height: Math.abs(marqueeEnd.y - marqueeStart.y),
      }
    : null;

  const renderElements = () => {
    const renderList: { el: CanvasElement; isChildOfActive: boolean }[] = [];

    elements.forEach((el) => {
      if (el.type === 'group') {
        if (activeGroupId === el.id) {
          return;
        }
        renderList.push({ el, isChildOfActive: false });
      } else if (el.groupId && el.groupId !== activeGroupId) {
        return;
      } else if (el.groupId && el.groupId === activeGroupId) {
        renderList.push({ el, isChildOfActive: true });
      } else if (!el.groupId) {
        renderList.push({ el, isChildOfActive: false });
      }
    });

    renderList.sort((a, b) => a.el.zIndex - b.el.zIndex);

    return renderList.map(({ el, isChildOfActive }) => (
      <CanvasElementRenderer
        key={el.id}
        element={el}
        isSelected={selectedElementIds.includes(el.id)}
        isMultiSelected={selectedElementIds.length > 1 && selectedElementIds.includes(el.id)}
        isChildOfActiveGroup={isChildOfActive}
        activeGroupId={activeGroupId}
        onSelect={(additive) => {
          selectElement(el.id, additive);
          if (el.type !== 'group' || activeGroupId !== el.id) {
            bringToFront(el.id);
          }
        }}
        onMove={(x, y) => moveElement(el.id, x, y)}
        onResize={(w, h) => resizeElement(el.id, w, h)}
        onUpdate={(updates) => updateElement(el.id, updates)}
        onDoubleClickGroup={() => {
          if (el.type === 'group') {
            enterGroup(el.id);
          }
        }}
      />
    ));
  };

  const renderSelectionIndicators = () => {
    if (selectedElementIds.length <= 1) return null;
    return selectedElementIds
      .filter((id) => {
        const el = elements.find((e) => e.id === id);
        return el && el.type !== 'group';
      })
      .map((id) => {
        const el = elements.find((e) => e.id === id)!;
        return (
          <div
            key={`sel-${id}`}
            className="pointer-events-none absolute ring-2 ring-blue-400 ring-offset-1 ring-offset-transparent"
            style={{
              left: el.x,
              top: el.y,
              width: el.width,
              height: el.height,
              transform: `rotate(${el.rotation}deg)`,
              zIndex: 99999,
            }}
          />
        );
      });
  };

  const renderActiveGroupIndicator = () => {
    if (!activeGroupId) return null;
    const group = elements.find((el) => el.id === activeGroupId);
    if (!group) return null;
    return (
      <div
        className="pointer-events-none absolute rounded border-2 border-dashed border-purple-500"
        style={{
          left: group.x - 4,
          top: group.y - 4,
          width: group.width + 8,
          height: group.height + 8,
          zIndex: 99998,
        }}
      >
        <div className="absolute -top-5 left-0 rounded bg-purple-500 px-2 py-0.5 text-[10px] font-medium text-white">
          编辑组内 · 按 Esc 退出
        </div>
      </div>
    );
  };

  return (
    <div className={`flex flex-1 items-center justify-center overflow-auto bg-gray-100 p-8 ${className}`}>
      <div
        ref={(node) => {
          canvasRef.current = node;
          if (typeof ref === 'function') {
            ref(node);
          } else if (ref) {
            (ref as React.MutableRefObject<HTMLDivElement>).current = node;
          }
        }}
        id="journal-canvas"
        className="relative shadow-2xl transition-shadow"
        style={{
          width: canvasWidth,
          height: canvasHeight,
          backgroundColor: canvasBackground,
          minWidth: canvasWidth,
          minHeight: canvasHeight,
          ...getPatternStyle(),
        }}
        onClick={handleCanvasClick}
        onMouseDown={handleCanvasMouseDown}
      >
        {renderElements()}

        {renderSelectionIndicators()}
        {renderActiveGroupIndicator()}

        {isMarquee && marqueeRect && marqueeRect.width > 0 && marqueeRect.height > 0 && (
          <div
            className="pointer-events-none absolute border-2 border-blue-500 bg-blue-500/10"
            style={marqueeRect}
          />
        )}

        {elements.length === 0 && (
          <div className="pointer-events-none flex h-full w-full flex-col items-center justify-center text-center">
            <div className="text-6xl opacity-30">📓</div>
            <p className="mt-4 text-lg font-medium text-gray-500">开始创作你的手账吧</p>
            <p className="mt-2 text-sm text-gray-400">从左侧素材库添加元素</p>
            <p className="mt-6 text-xs text-gray-400">
              💡 按住 Shift 点击可多选 · 拖拽框选 · Ctrl+G 组合 · Ctrl+Shift+G 取消组合
            </p>
          </div>
        )}
      </div>
    </div>
  );
});

Canvas.displayName = 'Canvas';

export default Canvas;
