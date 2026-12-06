import type { KeyboardEvent, PointerEvent } from "react";
import { useId, useRef, useState } from "react";

/**
 * Reordering a list: drag a row by its grip (mouse or finger), or focus the
 * grip and use ↑/↓. Pointer events rather than HTML5 drag and drop, which
 * touch screens never fire. Lists can nest: each only reacts to its own rows.
 *
 * @param keys a stable key per row, in order (react-hook-form field ids)
 * @param move moves a row from one index to another
 */
export const useSortableRows = (
    keys: string[],
    move: (from: number, to: number) => void,
) => {
    const listId = useId();
    const [dragIndex, setDragIndex] = useState<number | null>(null);
    const grips = useRef(new Map<string, HTMLButtonElement>());

    const moveRow = (from: number, to: number) => {
        if (to < 0 || to >= keys.length || from === to) return;
        const key = keys[from];
        move(from, to);
        // Keep keyboard focus on the moved row's grip.
        if (key) requestAnimationFrame(() => grips.current.get(key)?.focus());
    };

    /** Spread on each row. */
    const rowProps = (index: number) => ({
        "data-sort-list": listId,
        "data-sort-index": index,
        "data-dragging": dragIndex === index || undefined,
    });

    /** Spread on each row's grip button. */
    const gripProps = (index: number) => ({
        type: "button" as const,
        ref: (element: HTMLButtonElement | null) => {
            const key = keys[index];
            if (!key) return;
            if (element) grips.current.set(key, element);
            else grips.current.delete(key);
        },
        onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragIndex(index);
        },
        onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
            if (dragIndex === null) return;
            const over = document
                .elementFromPoint(event.clientX, event.clientY)
                ?.closest<HTMLElement>(
                    `[data-sort-list="${CSS.escape(listId)}"]`,
                );
            const target = Number(over?.dataset.sortIndex);
            if (over && !Number.isNaN(target) && target !== dragIndex) {
                move(dragIndex, target);
                setDragIndex(target);
            }
        },
        onPointerUp: () => setDragIndex(null),
        onPointerCancel: () => setDragIndex(null),
        onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
            if (event.key === "ArrowUp") {
                event.preventDefault();
                moveRow(index, index - 1);
            } else if (event.key === "ArrowDown") {
                event.preventDefault();
                moveRow(index, index + 1);
            }
        },
    });

    return { rowProps, gripProps };
};
