import { DatabaseZap } from "lucide-react";
import { MIGRATION_PENDING_MESSAGE } from "../lib/migrationGate";
import "./MigrationPendingState.css";

/**
 * Explicit fail-closed state for surfaces whose backing tables or views come
 * from migrations that are prepared but not yet approved and applied.
 *
 * Validating: Requirements 21.2, 21.3, 23.3
 */
export default function MigrationPendingState({ context = "This section" }) {
    return (
        <div className="migration-pending-state" role="status">
            <DatabaseZap size={34} />
            <h2>Awaiting database migration approval</h2>
            <p>
                {context} runs on database tables and views that are prepared as
                SQL migrations and have not been applied yet.
            </p>
            <p>{MIGRATION_PENDING_MESSAGE}</p>
        </div>
    );
}
