import type { CommandGroup } from "../../command";
import { entityNew } from "./entity";
import { migrationApply, migrationNew } from "./migration";
import {
    remoteLogin,
    remoteLogout,
    remotePhoto,
    remotePush,
    remoteRecipe,
} from "./remote/commands";
import { up } from "./up";

export const linlin: CommandGroup = {
    name: "linlin",
    description: "Linlin app",
    commands: [
        up,
        migrationNew,
        migrationApply,
        entityNew,
        remoteLogin,
        remoteLogout,
        remoteRecipe,
        remotePush,
        remotePhoto,
    ],
};
