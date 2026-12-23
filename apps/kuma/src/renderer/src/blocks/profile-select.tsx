import { useApi } from "#/api";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@monsieurtis/ui/components/select";

export const ProfileSelect = ({
    value,
    onChange,
}: {
    value: string;
    onChange: (id: string) => void;
}) => {
    const { data: profiles = [] } = useApi("listProfiles");
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger size="sm" aria-label="Profile">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {profiles.map((profile) => (
                    <SelectItem key={profile.id} value={profile.id}>
                        {profile.name}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
};

export const ModelSelect = ({
    value,
    onChange,
}: {
    /** `null`: the default model of the settings. */
    value: string | null;
    onChange: (model: string) => void;
}) => {
    const { data: state } = useApi("getState");
    const { data: models = [] } = useApi("listModels");
    const current = value ?? state?.model ?? "";
    const known = models.some((m) => m.id === current);
    return (
        <Select value={current} onValueChange={onChange}>
            <SelectTrigger size="sm" aria-label="Model">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {!known && current && (
                    <SelectItem value={current}>{current}</SelectItem>
                )}
                {models.map((model) => (
                    <SelectItem key={model.id} value={model.id}>
                        {model.name}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
};
