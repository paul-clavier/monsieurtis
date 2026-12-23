import { useNavigation } from "#/hooks/navigation";
import { PageHeader } from "#/layouts/page";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Empty,
    EmptyContent,
    EmptyHeader,
    EmptyTitle,
} from "@monsieurtis/ui/components/empty";
import { Kbd } from "@monsieurtis/ui/components/kbd";

export const HomePage = () => {
    const { openDialog } = useNavigation();
    return (
        <div className="flex h-full flex-col">
            <PageHeader title="" />
            <Empty>
                <EmptyHeader>
                    <EmptyTitle className="text-2xl">Kuma</EmptyTitle>
                </EmptyHeader>
                <EmptyContent>
                    <Button onClick={() => openDialog("new-session")}>
                        New session <Kbd>⌘N</Kbd>
                    </Button>
                </EmptyContent>
            </Empty>
        </div>
    );
};
