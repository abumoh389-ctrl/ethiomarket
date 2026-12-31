import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSignedImage } from "../services/supabase";
import "./PreviewWorkerCard.css";

// ============================================================================
// PREVIEW WORKER SERVICE CARD
// ============================================================================

export default function PreviewWorkerCard({ worker }) {
    const [imageSrc, setImageSrc] = useState(null);
    const [failed, setFailed] = useState(false);
    const [mounted, setMounted] = useState(true);

    useEffect(() => {
        let active = mounted;
        async function load() {
            if (!worker?.id) { if (active) setFailed(true); return; }
            try {
                const { data, error } = await getSignedImage("worker-portfolio", {
                    path: "",
                    service_id: worker.id,
                    display_order: 0,
                });
                // Actually use direct Supabase call since we need portfolio images
                if (!active) return;
                const { data: imgData, error: imgError } = await window.supabase
                    .from("worker_portfolio_images")
                    .select("image_url")
                    .eq("service_id", worker.id)
                    .eq("display_order", 0)
                    .maybeSingle();
                if (imgError || !active) { if (active) setFailed(true); return; }
                const path = imgData?.image_url;
                if (!path) { setFailed(true); return; }
                const { data: signed } = await window.supabase
                    .from("worker-portfolio")
                    .getPublicUrl(path);
                if (signed) { setImageSrc(signed); setFailed(false); }
                else { setFailed(true); }
            } catch {
                if (active) setFailed(true);
            }
        }
        if (worker?.id) load();
        else if (active) setFailed(true);
        return () => { active = false; };
    }, [worker?.id, mounted]);

    const isPlaceholder = failed || !imageSrc;
    const resolvedSrc = isPlaceholder
        ? previewImage({ category: "worker", width: 400, height: 300, label: "Work Sample" })
        : imageSrc;

    const name = worker?.display_name || "Skilled worker";
    const service = worker?.title || worker?.category || "Professional service";
    const price = worker?.price
        ? `${Number(worker.price).toLocaleString()} ETB / ${worker?.price_unit || "task"}`
        : "Negotiable";

    return (
        <article className="preview-worker-card">
            <Link to={`/workers/${worker?.id}`} className="preview-worker-img-wrap">
                <img src={resolvedSrc} alt={name} className="preview-worker-img" />
                {isPlaceholder && <span className="preview-placeholder-badge">PREVIEW IMAGE</span>}
            </Link>
            <div className="preview-worker-body">
                <Link to={`/workers/${worker?.id}`} className="preview-worker-name">
                    {name}
                    {worker?.is_verified && <BadgeCheck size={13} />}
                </Link>
                <span className="preview-worker-service">{service}</span>
                <span className="preview-worker-price">{price}</span>
                <span className="preview-worker-loc"><i data-lucide="map-pin" size={12} /> {worker?.city || worker?.region || "Ethiopia"}</span>
                <Link to={`/workers/${worker?.id}`} className="preview-worker-link">View worker</Link>
            </div>
        </article>
    );
}
