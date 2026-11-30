import {
    LEGACY_OWNER_ID,
    SETUP_REPOSITORY,
    SETUP_VIEW_REPOSITORY,
} from "@/domain/injection-tokens";
import type { SetupViewRepository } from "@/domain/setup-view/setup-view.repository";
import type { SetupRepository } from "@/domain/setup/setup.repository";
import {
    Inject,
    Injectable,
    Logger,
    OnApplicationBootstrap,
} from "@nestjs/common";

/** Owner stamped on rows that predate auth (migration add_setup_ownership). */
export const LEGACY_OWNER_PLACEHOLDER = "legacy";

/**
 * Hands pre-auth setups and views to a real user. On boot, when
 * `LINLIN_LEGACY_OWNER_ID` (a Kratos identity ID) is configured, every row
 * still owned by the `legacy` placeholder is reassigned to it. Idempotent:
 * once claimed there is nothing left to move.
 */
@Injectable()
export class LegacyOwnershipService implements OnApplicationBootstrap {
    private readonly logger = new Logger(LegacyOwnershipService.name);

    constructor(
        @Inject(LEGACY_OWNER_ID)
        private readonly legacyOwnerId: string | undefined,
        @Inject(SETUP_REPOSITORY)
        private readonly setupRepository: SetupRepository,
        @Inject(SETUP_VIEW_REPOSITORY)
        private readonly setupViewRepository: SetupViewRepository,
    ) {}

    async onApplicationBootstrap(): Promise<void> {
        if (!this.legacyOwnerId) return;
        const [setups, views] = await Promise.all([
            this.setupRepository.reassignOwner(
                LEGACY_OWNER_PLACEHOLDER,
                this.legacyOwnerId,
            ),
            this.setupViewRepository.reassignOwner(
                LEGACY_OWNER_PLACEHOLDER,
                this.legacyOwnerId,
            ),
        ]);
        if (setups + views > 0) {
            this.logger.log(
                `Assigned ${setups} legacy setup(s) and ${views} view(s) to ${this.legacyOwnerId}`,
            );
        }
    }
}
