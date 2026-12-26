import { expect, it } from "vitest";
import { createTaskQueue } from "./create-task-queue";

it.each([
    "redis://localhost",
    "cloudtasks://project/region/queue",
    "cloudtasks://project?target=https://a.test&account=a@b.c",
])("refuses %s", (url) => expect(() => createTaskQueue(url)).toThrow());

it("opens the queue of the URL", () => {
    expect(createTaskQueue("memory://localhost:8000")).toBeDefined();
    expect(
        createTaskQueue(
            "cloudtasks://p/r/q?target=https://a.test&account=a@b.c",
        ),
    ).toBeDefined();
});
