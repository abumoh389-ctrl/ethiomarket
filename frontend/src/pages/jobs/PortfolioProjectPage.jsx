import { useParams } from "react-router-dom";

import PortfolioProjectDetails from "../../components/PortfolioProjectDetails";
import useViewTracking from "../../hooks/useViewTracking";
import "./PortfolioProjectPage.css";

/**
 * PortfolioProjectPage — route wrapper for a public portfolio project view.
 *
 * Mounts the full PortfolioProjectDetails component for the given projectId
 * and fires a deduplicated view event through useViewTracking.
 *
 * Route: /portfolio-projects/:projectId
 *
 * Validating: Requirements 6.3, 15.1
 */
export default function PortfolioProjectPage() {
    const { projectId } = useParams();

    useViewTracking("portfolio_project", projectId);

    return <PortfolioProjectDetails projectId={projectId} />;
}
