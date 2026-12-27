import {
    GEMINI_API_KEY,
    GEMINI_MODEL,
    HAWKEYE_API_URL,
    HOST,
    PORT,
} from "./app.constants";
import { answer } from "./domain/answer";
import { createGemini } from "./infrastructure/gemini";
import { createRunSql } from "./infrastructure/hawkeye.client";
import { createAgentServer } from "./presentation/server";

if (!GEMINI_API_KEY) throw new Error("Set GEMINI_API_KEY");
const gemini = createGemini(GEMINI_MODEL);

createAgentServer(({ messages, token }, signal) =>
    answer({
        ...gemini,
        messages,
        runSql: createRunSql(HAWKEYE_API_URL, token, signal),
        signal,
    }),
).listen(PORT, HOST, () => {
    console.log(`Listening on ${HOST}:${PORT}`);
});
