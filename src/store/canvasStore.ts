import { create } from 'zustand';
import type { CanvasElement, Theme, ColorPalette, ThemeId } from '@/types';
import { themes } from '@/data/themes';
import { generateColorPalette } from '@/lib/colorUtils';

interface CanvasState {
  elements: CanvasElement[];
  selectedElementId: string | null;
  selectedElementIds: string[];
  activeGroupId: string | null;
  currentTheme: Theme;
  currentThemeId: ThemeId;
  colorPalette: ColorPalette;
  canvasBackground: string;
  canvasWidth: number;
  canvasHeight: number;
  nextZIndex: number;

  addElement: (element: Omit<CanvasElement, 'id' | 'zIndex'>) => void;
  updateElement: (id: string, updates: Partial<CanvasElement>) => void;
  deleteElement: (id: string) => void;
  selectElement: (id: string | null, additive?: boolean) => void;
  selectMultipleElements: (ids: string[]) => void;
  clearSelection: () => void;
  moveElement: (id: string, x: number, y: number) => void;
  resizeElement: (id: string, width: number, height: number) => void;
  bringToFront: (id: string) => void;
  sendToBack: (id: string) => void;
  duplicateElement: (id: string) => void;
  clearCanvas: () => void;

  groupSelected: () => void;
  ungroupSelected: () => void;
  enterGroup: (groupId: string) => void;
  exitGroup: () => void;
  moveGroup: (groupId: string, deltaX: number, deltaY: number) => void;
  resizeGroup: (groupId: string, newWidth: number, newHeight: number) => void;
  duplicateGroup: (groupId: string) => void;
  deleteGroup: (groupId: string) => void;

  setTheme: (themeId: ThemeId) => void;
  setPrimaryColor: (color: string) => void;
  setCanvasBackground: (color: string) => void;
  setCanvasSize: (width: number, height: number) => void;
}

let elementIdCounter = 0;
const generateId = () => `elem_${Date.now()}_${elementIdCounter++}`;

const getGroupBounds = (children: CanvasElement[]) => {
  const xs = children.map((c) => c.x);
  const ys = children.map((c) => c.y);
  const xe = children.map((c) => c.x + c.width);
  const ye = children.map((c) => c.y + c.height);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    width: Math.max(...xe) - Math.min(...xs),
    height: Math.max(...ye) - Math.min(...ys),
  };
};

export const useCanvasStore = create<CanvasState>((set, get) => ({
  elements: [],
  selectedElementId: null,
  selectedElementIds: [],
  activeGroupId: null,
  currentTheme: themes.retro,
  currentThemeId: 'retro',
  colorPalette: generateColorPalette(themes.retro.primaryColor),
  canvasBackground: themes.retro.backgroundColor,
  canvasWidth: 800,
  canvasHeight: 1000,
  nextZIndex: 1,

  addElement: (elementData) => {
    const state = get();
    const newElement: CanvasElement = {
      ...elementData,
      id: generateId(),
      zIndex: state.nextZIndex,
    };
    set({
      elements: [...state.elements, newElement],
      selectedElementId: newElement.id,
      selectedElementIds: [newElement.id],
      nextZIndex: state.nextZIndex + 1,
    });
  },

  updateElement: (id, updates) => {
    set((state) => ({
      elements: state.elements.map((el) =>
        el.id === id ? { ...el, ...updates } : el
      ),
    }));
  },

  deleteElement: (id) => {
    const state = get();
    const element = state.elements.find((el) => el.id === id);
    if (!element) return;

    let newElements = [...state.elements];
    let removedGroupId: string | null = null;
    if (element.type === 'group' && element.childrenIds) {
      newElements = newElements.filter(
        (el) => el.id !== id && !element.childrenIds!.includes(el.id)
      );
      if (state.activeGroupId === id) {
        removedGroupId = id;
      }
    } else {
      if (element.groupId) {
        const parentGroup = newElements.find((g) => g.id === element.groupId);
        if (parentGroup && parentGroup.childrenIds) {
          newElements = newElements.map((g) =>
            g.id === parentGroup.id
              ? {
                  ...g,
                  childrenIds: g.childrenIds!.filter((cid) => cid !== id),
                }
              : g
          );
          const updatedGroup = newElements.find((g) => g.id === parentGroup.id);
          if (updatedGroup && updatedGroup.childrenIds && updatedGroup.childrenIds.length === 0) {
            newElements = newElements.filter((g) => g.id !== parentGroup.id);
            if (state.activeGroupId === parentGroup.id) {
              removedGroupId = parentGroup.id;
            }
          } else if (updatedGroup && updatedGroup.childrenIds) {
            const remainingChildren = newElements.filter((el) =>
              updatedGroup.childrenIds!.includes(el.id)
            );
            if (remainingChildren.length > 0) {
              const bounds = getGroupBounds(remainingChildren);
              newElements = newElements.map((g) =>
                g.id === parentGroup.id ? { ...g, ...bounds } : g
              );
            }
          }
        }
      }
      newElements = newElements.filter((el) => el.id !== id);
    }

    set({
      elements: newElements,
      selectedElementId:
        state.selectedElementId === id ? null : state.selectedElementId,
      selectedElementIds: state.selectedElementIds.filter((sid) => sid !== id),
      activeGroupId: removedGroupId ? null : state.activeGroupId,
    });
  },

  selectElement: (id, additive = false) => {
    const state = get();
    if (additive && id) {
      const alreadySelected = state.selectedElementIds.includes(id);
      const newIds = alreadySelected
        ? state.selectedElementIds.filter((sid) => sid !== id)
        : [...state.selectedElementIds, id];
      set({
        selectedElementId: newIds.length > 0 ? id : null,
        selectedElementIds: newIds,
      });
    } else if (id) {
      set({
        selectedElementId: id,
        selectedElementIds: [id],
      });
    } else {
      set({
        selectedElementId: null,
        selectedElementIds: [],
      });
    }
  },

  selectMultipleElements: (ids) => {
    set({
      selectedElementId: ids.length > 0 ? ids[0] : null,
      selectedElementIds: ids,
    });
  },

  clearSelection: () => {
    set({
      selectedElementId: null,
      selectedElementIds: [],
    });
  },

  moveElement: (id, x, y) => {
    const state = get();
    const element = state.elements.find((el) => el.id === id);
    if (!element) return;

    if (element.type === 'group' && element.childrenIds) {
      const dx = x - element.x;
      const dy = y - element.y;
      set((s) => ({
        elements: s.elements.map((el) => {
          if (el.id === id) {
            return { ...el, x, y };
          }
          if (element.childrenIds!.includes(el.id)) {
            return { ...el, x: el.x + dx, y: el.y + dy };
          }
          return el;
        }),
      }));
    } else {
      set((state) => ({
        elements: state.elements.map((el) =>
          el.id === id ? { ...el, x, y } : el
        ),
      }));
    }
  },

  resizeElement: (id, width, height) => {
    const state = get();
    const element = state.elements.find((el) => el.id === id);
    if (!element) return;

    if (element.type === 'group' && element.childrenIds) {
      const scaleX = width / element.width;
      const scaleY = height / element.height;
      set((s) => ({
        elements: s.elements.map((el) => {
          if (el.id === id) {
            return { ...el, width, height };
          }
          if (element.childrenIds!.includes(el.id)) {
            const relX = (el.x - element.x) * scaleX;
            const relY = (el.y - element.y) * scaleY;
            return {
              ...el,
              x: element.x + relX,
              y: element.y + relY,
              width: el.width * scaleX,
              height: el.height * scaleY,
            };
          }
          return el;
        }),
      }));
    } else {
      set((state) => ({
        elements: state.elements.map((el) =>
          el.id === id ? { ...el, width, height } : el
        ),
      }));
    }
  },

  bringToFront: (id) => {
    const state = get();
    const element = state.elements.find((el) => el.id === id);
    let currentZ = state.nextZIndex;
    const newState = { ...state };

    if (element && element.type === 'group' && element.childrenIds) {
      const childrenWithGroup = [id, ...element.childrenIds].sort(
        (a, b) =>
          (state.elements.find((e) => e.id === a)?.zIndex || 0) -
          (state.elements.find((e) => e.id === b)?.zIndex || 0)
      );
      newState.elements = state.elements.map((el) => {
        if (childrenWithGroup.includes(el.id)) {
          const idx = childrenWithGroup.indexOf(el.id);
          return { ...el, zIndex: currentZ + idx };
        }
        return el;
      });
      currentZ += childrenWithGroup.length;
    } else {
      newState.elements = state.elements.map((el) =>
        el.id === id ? { ...el, zIndex: currentZ } : el
      );
      currentZ += 1;
    }
    set({ ...newState, nextZIndex: currentZ });
  },

  sendToBack: (id) => {
    set((state) => {
      const element = state.elements.find((el) => el.id === id);
      let minZ = Math.min(...state.elements.map((el) => el.zIndex));

      if (element && element.type === 'group' && element.childrenIds) {
        const childrenWithGroup = [id, ...element.childrenIds].sort(
          (a, b) =>
            (state.elements.find((e) => e.id === a)?.zIndex || 0) -
            (state.elements.find((e) => e.id === b)?.zIndex || 0)
        );
        return {
          elements: state.elements.map((el) => {
            if (childrenWithGroup.includes(el.id)) {
              const idx = childrenWithGroup.indexOf(el.id);
              return { ...el, zIndex: minZ + idx - childrenWithGroup.length };
            }
            return el;
          }),
        };
      }

      return {
        elements: state.elements.map((el) =>
          el.id === id ? { ...el, zIndex: minZ - 1 } : el
        ),
      };
    });
  },

  duplicateElement: (id) => {
    const state = get();
    const element = state.elements.find((el) => el.id === id);
    if (!element) return;

    if (element.type === 'group' && element.childrenIds) {
      const idMap: Record<string, string> = {};
      let newZIndex = state.nextZIndex;
      const newGroupChildren = element.childrenIds.map((cid) => {
        const child = state.elements.find((e) => e.id === cid);
        if (!child) return null;
        const newId = generateId();
        idMap[cid] = newId;
        const newChild: CanvasElement = {
          ...child,
          id: newId,
          x: child.x + 20,
          y: child.y + 20,
          zIndex: newZIndex++,
        };
        return newChild;
      }).filter(Boolean) as CanvasElement[];

      const newGroupId = generateId();
      idMap[element.id] = newGroupId;
      const bounds = getGroupBounds(newGroupChildren);

      const newGroup: CanvasElement = {
        ...element,
        id: newGroupId,
        ...bounds,
        zIndex: newZIndex++,
        childrenIds: newGroupChildren.map((c) => c.id),
      };

      newGroupChildren.forEach((c) => {
        c.groupId = newGroupId;
      });

      set({
        elements: [...state.elements, ...newGroupChildren, newGroup],
        selectedElementId: newGroupId,
        selectedElementIds: [newGroupId],
        nextZIndex: newZIndex,
      });
    } else {
      const newId = generateId();
      const newElement: CanvasElement = {
        ...element,
        id: newId,
        x: element.x + 20,
        y: element.y + 20,
        zIndex: state.nextZIndex,
      };
      if (element.groupId) {
        newElement.groupId = element.groupId;
      }

      let newElements = [...state.elements, newElement];
      if (element.groupId) {
        const parentGroup = newElements.find((g) => g.id === element.groupId);
        if (parentGroup && parentGroup.childrenIds) {
          const allChildren = newElements.filter((el) =>
            [...parentGroup.childrenIds!, newId].includes(el.id)
          );
          const bounds = getGroupBounds(allChildren);
          newElements = newElements.map((el) => {
            if (el.id === element.groupId) {
              return {
                ...el,
                childrenIds: [...el.childrenIds!, newId],
                ...bounds,
              };
            }
            return el;
          });
        }
      }

      set({
        elements: newElements,
        selectedElementId: newId,
        selectedElementIds: [newId],
        nextZIndex: state.nextZIndex + 1,
      });
    }
  },

  clearCanvas: () => {
    set({
      elements: [],
      selectedElementId: null,
      selectedElementIds: [],
      activeGroupId: null,
      nextZIndex: 1,
    });
  },

  groupSelected: () => {
    const state = get();
    const ids = state.selectedElementIds;
    if (ids.length < 2) return;

    const children = ids
      .map((id) => state.elements.find((e) => e.id === id))
      .filter(Boolean) as CanvasElement[];

    const bounds = getGroupBounds(children);
    const groupId = generateId();

    let zIndexCounter = state.nextZIndex;
    const sortedChildren = [...children].sort((a, b) => a.zIndex - b.zIndex);
    const updatedChildren = sortedChildren.map((child, idx) => ({
      ...child,
      groupId,
      zIndex: zIndexCounter + idx,
    }));

    const groupZIndex = zIndexCounter + sortedChildren.length;
    zIndexCounter = groupZIndex + 1;

    const groupElement: CanvasElement = {
      id: groupId,
      type: 'group',
      ...bounds,
      rotation: 0,
      zIndex: groupZIndex,
      childrenIds: updatedChildren.map((c) => c.id),
    };

    const remainingElements = state.elements.filter(
      (e) => !ids.includes(e.id)
    );

    set({
      elements: [...remainingElements, ...updatedChildren, groupElement],
      selectedElementId: groupId,
      selectedElementIds: [groupId],
      nextZIndex: zIndexCounter,
    });
  },

  ungroupSelected: () => {
    const state = get();
    if (!state.selectedElementId) return;
    const group = state.elements.find((e) => e.id === state.selectedElementId);
    if (!group || group.type !== 'group' || !group.childrenIds) return;

    const newElements = state.elements
      .filter((e) => e.id !== group.id)
      .map((e) => {
        if (group.childrenIds!.includes(e.id)) {
          const { groupId: _omit, ...rest } = e;
          return rest;
        }
        return e;
      });

    set({
      elements: newElements,
      selectedElementId: null,
      selectedElementIds: [],
      activeGroupId: state.activeGroupId === group.id ? null : state.activeGroupId,
    });
  },

  enterGroup: (groupId) => {
    const state = get();
    const group = state.elements.find((e) => e.id === groupId);
    if (group && group.type === 'group') {
      set({
        activeGroupId: groupId,
        selectedElementId: null,
        selectedElementIds: [],
      });
    }
  },

  exitGroup: () => {
    const state = get();
    if (state.activeGroupId) {
      set({
        activeGroupId: null,
        selectedElementId: state.activeGroupId,
        selectedElementIds: [state.activeGroupId],
      });
    }
  },

  moveGroup: (groupId, deltaX, deltaY) => {
    const state = get();
    const group = state.elements.find((e) => e.id === groupId);
    if (!group || group.type !== 'group' || !group.childrenIds) return;

    set((s) => ({
      elements: s.elements.map((el) => {
        if (el.id === groupId) {
          return { ...el, x: el.x + deltaX, y: el.y + deltaY };
        }
        if (group.childrenIds!.includes(el.id)) {
          return { ...el, x: el.x + deltaX, y: el.y + deltaY };
        }
        return el;
      }),
    }));
  },

  resizeGroup: (groupId, newWidth, newHeight) => {
    const state = get();
    const group = state.elements.find((e) => e.id === groupId);
    if (!group || group.type !== 'group' || !group.childrenIds) return;

    const scaleX = newWidth / group.width;
    const scaleY = newHeight / group.height;

    set((s) => ({
      elements: s.elements.map((el) => {
        if (el.id === groupId) {
          return { ...el, width: newWidth, height: newHeight };
        }
        if (group.childrenIds!.includes(el.id)) {
          const relX = (el.x - group.x) * scaleX;
          const relY = (el.y - group.y) * scaleY;
          return {
            ...el,
            x: group.x + relX,
            y: group.y + relY,
            width: el.width * scaleX,
            height: el.height * scaleY,
          };
        }
        return el;
      }),
    }));
  },

  duplicateGroup: (groupId) => {
    get().duplicateElement(groupId);
  },

  deleteGroup: (groupId) => {
    get().deleteElement(groupId);
  },

  setTheme: (themeId) => {
    const theme = themes[themeId];
    set({
      currentTheme: theme,
      currentThemeId: themeId,
      colorPalette: generateColorPalette(theme.primaryColor),
      canvasBackground: theme.backgroundColor,
    });
  },

  setPrimaryColor: (color) => {
    set({
      colorPalette: generateColorPalette(color),
    });
  },

  setCanvasBackground: (color) => {
    set({ canvasBackground: color });
  },

  setCanvasSize: (width, height) => {
    set({ canvasWidth: width, canvasHeight: height });
  },
}));
