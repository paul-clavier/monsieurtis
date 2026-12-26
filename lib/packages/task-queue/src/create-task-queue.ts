import { cloudTasksQueue } from "./drivers/cloud-tasks";
import { memoryQueue } from "./drivers/memory";
import type { TaskQueue } from "./task-queue";

/**
 * Opens the queue that a URL names, like a database's. Its scheme picks the
 * driver, so that an app never knows which platform it runs on:
 *
 * - `memory://localhost:8000`: in this process, for development. The address is
 *   the app's own.
 * - `cloudtasks://<project>/<region>/<queue>?target=<the app's URL>&account=<the
 *   service account that signs the calls>`: Google Cloud Tasks.
 */
export const createTaskQueue = (url: string): TaskQueue => {
    const { protocol } = new URL(url);
    switch (protocol) {
        case "memory:":
            return memoryQueue(new URL(url));
        case "cloudtasks:":
            return cloudTasksQueue(new URL(url));
        default:
            throw new Error(`No task queue for ${protocol}//`);
    }
};
