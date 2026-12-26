export interface Task {
    /** The route of this app that does the work, e.g. `/tasks/routines`. */
    path: string;
    /** Sent as JSON. */
    body?: object;
    /** Not before this time. Right away without it. */
    at?: Date;
}

/**
 * Work for later, that survives a restart: the queue calls the app back over
 * HTTP, and again later when the answer isn't a 2xx.
 *
 * What an app can count on, whatever the driver:
 * - a task runs at least once, so its route must bear to run twice;
 * - the same `path`, `body` and `at` asked twice may make one task;
 * - a time further than the queue can hold comes early: the route looks at the
 *   clock, and asks again.
 */
export interface TaskQueue {
    add: (task: Task) => Promise<void>;
    /** Whether a call to a task's route comes from the queue. */
    isCaller: (authorization: string | undefined) => Promise<boolean>;
    /** Forgets what waits in this process, if anything does. */
    close: () => void;
}
