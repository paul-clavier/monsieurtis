const need = (name: string): string => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is missing`);
    return value;
};

export const DATABASE_URL = need("DATABASE_URL");

/** What wakes this service up later: see `@monsieurtis/task-queue`. */
export const TASK_QUEUE_URL = need("TASK_QUEUE_URL");
