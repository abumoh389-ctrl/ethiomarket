
exports.getWorkers = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("worker_services_feed")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(50);

        if (error) throw error;

        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

exports.getWorker = async (req, res, next) => {
    try {
        const { data: profile, error } = await req.supabase
            .from("worker_profiles")
            .select("*")
            .eq("id", req.params.id)
            .eq("moderation_status", "approved")
            .maybeSingle();

        if (error) throw error;

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: "Worker not found.",
            });
        }

        const { data: services, error: serviceError } = await req.supabase
            .from("worker_services_feed")
            .select("*")
            .eq("worker_profile_id", req.params.id);

        if (serviceError) throw serviceError;

        const { data: portfolio, error: portfolioError } = await req.supabase
            .from("worker_portfolio")
            .select("*")
            .eq("worker_profile_id", req.params.id)
            .order("sort_order");

        if (portfolioError) throw portfolioError;

        res.json({
            success: true,
            data: { ...profile, services, portfolio },
        });
    } catch (error) {
        next(error);
    }
};

exports.createWorkerProfile = async (req, res, next) => {
    try {
        const fields = [
            "display_name",
            "category_id",
            "skills",
            "description",
            "experience_years",
            "experience_text",
            "region",
            "zone",
            "city",
            "area",
            "service_areas",
            "availability",
            "available_days",
            "languages",
            "certificates",
            "phone_visibility",
        ];

        const payload = {};

        for (const key of fields) {
            if (Object.prototype.hasOwnProperty.call(req.body, key)) {
                payload[key] = req.body[key];
            }
        }

        if (!payload.display_name || !payload.description ||
            !payload.region || !payload.city) {
            return res.status(400).json({
                success: false,
                message: "Worker profile information is incomplete.",
            });
        }

        payload.user_id = req.user.id;
        payload.moderation_status = "pending";

        const { data, error } = await req.supabase
            .from("worker_profiles")
            .insert(payload)
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

exports.createService = async (req, res, next) => {
    try {
        const {
            worker_profile_id,
            title,
            category_id,
            description,
            region,
            zone,
            city,
            area,
            service_areas,
            price_type,
            price_amount,
            price_max,
            price_unit,
            availability,
        } = req.body;

        if (!worker_profile_id || !title || !description ||
            !category_id || !region || !city || !price_type) {
            return res.status(400).json({
                success: false,
                message: "Required service information is missing.",
            });
        }

        const { data: worker, error: workerError } = await req.supabase
            .from("worker_profiles")
            .select("id")
            .eq("id", worker_profile_id)
            .eq("user_id", req.user.id)
            .maybeSingle();

        if (workerError) throw workerError;

        if (!worker) {
            return res.status(403).json({
                success: false,
                message: "You cannot create a service for this worker profile.",
            });
        }

        const { data, error } = await req.supabase
            .from("worker_services")
            .insert({
                worker_profile_id,
                owner_id: req.user.id,
                title,
                category_id,
                description,
                region,
                zone: zone || null,
                city,
                area: area || null,
                service_areas: service_areas || [],
                price_type,
                price_amount: price_amount ?? null,
                price_max: price_max ?? null,
                price_unit: price_unit || null,
                availability: availability || "available_now",
                moderation_status: "approved",
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};
