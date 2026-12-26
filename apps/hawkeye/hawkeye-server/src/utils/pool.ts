/** Runs a task on each item, `size` at a time. Stops at the first error. */
export async function runPool<Item>(
    items: Item[],
    size: number,
    run: (item: Item) => Promise<void>,
): Promise<void> {
    let next = 0;
    let hasFailed = false;
    const worker = async () => {
        while (next < items.length && !hasFailed) {
            try {
                await run(items[next++]!);
            } catch (error) {
                hasFailed = true;
                throw error;
            }
        }
    };
    await Promise.all(Array.from({ length: size }, worker));
}
