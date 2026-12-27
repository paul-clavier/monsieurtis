import { Message } from "@/blocks/components/message";

export const NotFoundPage = () => (
    <>
        <title>Page not found | Hawkeye</title>
        <meta name="robots" content="noindex" />
        <Message
            title="Page not found"
            detail="Nothing is at this address. The pages are at the top."
        />
    </>
);
